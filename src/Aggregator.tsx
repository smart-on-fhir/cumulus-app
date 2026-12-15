import React                  from "react"
import { request }            from "./backend"
import { humanizeColumnName } from "./utils"
import { app }                from "./types"


export interface Metadata {
    [site: string]: {
        [study: string]: {
            [pkg: string]: {
                [version: string]: {
                    last_upload     : string // date
                    last_data_update: string | null
                    last_aggregation: string | null
                    last_error      : string | null
                    deleted         : string | null
                    transaction_format_version: number
                }
            }
        }
    }
}

/**
 * The little that is known about every study from /data-packages alone: its ID
 * and a label made from it (see getStudyLabels). For lists of all studies, like
 * the navigation tree or the subscription form, which shouldn't need the
 * studies endpoint. Not every study is in /studies yet, but every study with
 * data has packages.
 */
export interface StudyLabel {
    id: string
    label: string
}

/**
 * A study as described by the studies endpoint. The same as StudyLabel for
 * now, but kept separate on purpose: it is meant to grow as /studies returns
 * more (periods, owner...), while StudyLabel stays this small.
 */
export interface Study {
    id: string
    label: string
    // periods: Record<string, StudyPeriod>
}

/** One version of a study in /studies, as the aggregator sends it */
export interface StudyMetadata {
    study_prefix        : string // example: "core"
    description        ?: string
    study_owner        ?: string // example: "boston_childrens"
    study_owner_display?: string // example: "Boston Childrens"

    /** By `<study>__<table>__<version>`, or `<study>__<table>` (older aggregators) */
    tables             ?: Record<string, {
        description?: string
        columns    ?: Record<string, {
            type: string,
            distinct_values_count?: number
            description?: string
            details?: string
            name?: string
            display?: string
        }>
    }>

    /**
     * Not used yet, and its format isn't settled on the aggregator side, so
     * this type may be out of date. Only some studies have it.
     */
    data_dictionary?: {
        name       : string
        display    : string
        description: string
        details    : string // can be empty
        type       : string // data type
    }[]
}

export interface StudyPeriod {
    earliest_date: string
    latest_date: string
    last_data_update: string
    study_period_format_version: number
    
    version: string
    site: string
    study: string
}

export interface DataPackage {
    column_types_format_version: string // example: "1"
    columns                    : Record<string, DataPackageColumn>
    id                         : string // example: "core__count_condition_icd10_month"
    last_data_update           : string // example: "2024-09-30T18:13:49.211590+00:00"
    name                       : string // example: "count_condition_icd10_month"
    study                      : string // example: "core"
    total                      : number // example: 1359
    version                    : string // example: "000"
    type                      ?: "cube" | "flat"
    s3_path                   ?: string
    site                      ?: string
}

/** A column as the backend sends it (DataPackageColumn in backend/routes/aggregator.ts) */
export interface DataPackageColumn {
    name: string
    dataType: app.supportedDataType
    type: string
    label: string
    description: string
    details: string
    distinct_values_count?: number

    /** False if the backend guessed and checked the type itself */
    typeTrusted?: boolean
}

export interface Site {
    id: string
    name: string
    studies: Record<string, Record<string, StudyPeriod>>
}

export type DataPackageColumnDataType = "string" | "integer" | "float" | "boolean" | "year" | "month" | "week" | "day"

export class AggregatorError extends Error {
    constructor(message: string) {
        super(message)
        this.name = "AggregatorError"
        this.message = message
    }
}

function filter<T>(data: T[], props: Partial<T>): T[] {
    return data.filter(x => {
        for (const propName in props) {
            if (props[propName] !== x[propName]) return false
        }
        return true
    })
}

/**
 * Used to check if a local subscription can be upgraded to newer data package.
 * Compares the local package with a remote one and returns true if they are
 * compatible. To be considered compatible:
 * - Both packages should have the same `column_types_format_version`
 * - All local columns should exist in the remote package
 * - All local columns should have the same data type as in the remote package
 */
function packageColumnsChanged(local: DataPackage, remote: DataPackage): boolean {
    if (local.column_types_format_version !== remote.column_types_format_version) return true

    for (const name in local.columns) {
        const remoteColumn = remote.columns[name]
        
        // Remote columns does not exist
        if (!remoteColumn) {
            return true
        }
        
        const localColumn = local.columns[name]
        
        // Remote columns has different data type
        if (JSON.stringify(localColumn) !== JSON.stringify(remoteColumn)) {
            return true
        }
    }

    return false
}

export function humanizePackageId(id: string) {
    const [study, name, version] = id.trim().split("__")
    return `${humanizeColumnName(study)}/${humanizeColumnName(name)}/${version}`
}

/**
 * The name of the study table a package comes from. Flat packages have one per
 * site, and their names end with "__{site}".
 */
export function getTableName(pkg: Pick<DataPackage, "name" | "site" | "type">) {
    const suffix = "__" + pkg.site
    return pkg.type === "flat" && pkg.site && pkg.name.endsWith(suffix) ?
        pkg.name.slice(0, -suffix.length) :
        pkg.name
}

/**
 * The package's table in a study version's metadata. Tables are keyed
 * `<study>__<table>__<version>`, or `<study>__<table>` by older aggregators.
 */
export function getStudyTable(study: StudyMetadata, pkg: Pick<DataPackage, "study" | "name" | "site" | "type">, version: string) {
    const table = pkg.study + "__" + getTableName(pkg)
    return study.tables?.[table + "__" + version] || study.tables?.[table]
}

class Aggregator
{
    private cache: Record<string, any> = {}

    public baseUrl = ""

    private _packages: DataPackage[] | undefined

    public async initialize() {
        if (!this._packages) {
            const result: DataPackage[] = await this.fetch("/api/aggregator/data-packages")
            
            if (!Array.isArray(result)) {
                throw new AggregatorError(`Expected array of data packages but got ${typeof result}`)
            }
            // assert(Array.isArray(result), `Expected array of data packages but got ${typeof result}`, AggregatorError)

            this._packages = result
        }

        return this
    }

    get packages() {
        if (!this._packages) {
            throw new AggregatorError("Aggregator not initialized")
        }
        return this._packages
    }

    private async fetch(uri: string) {
        try {
            if (!this.cache[uri]) {
                this.cache[uri] = request(uri, { includeResponse: true })
                    .then(({ response, body }) => {
                        this.baseUrl = String(response.headers.get("X-Upstream") || "")
                        if (!response.ok) {
                            throw new AggregatorError(body.message || body)
                        }
                        return body
                    })
            }
            return await this.cache[uri]
        } catch (ex) {
            throw new AggregatorError((ex as Error).message)
        }
    }

    public async getMetadata(): Promise<Metadata> {
        return this.fetch("/api/aggregator/metadata")
    }

    public async getAllStudyPeriods(): Promise<StudyPeriod[]> {
        const out: StudyPeriod[] = []
        const data = await this.fetch("/api/aggregator/study-periods")
        
        for (const siteId in data) {
            const site = data[siteId]
            for (const studyId in site) {
                const study = site[studyId]
                for (const version in study) {
                    out.push({
                        ...study[version],
                        version,
                        site: siteId,
                        study: studyId
                    })
                }
            }
        }
        // console.log("getStudyPeriods:", out)
        return out
    }

    public async getSites(): Promise<Site[]> {
        const data = await this.fetch("/api/aggregator/study-periods")
        return Object.keys(data).map(k => {
            const studies = data[k]
            return {
                id: k,
                name: humanizeColumnName(k),
                studies
            }
        })
    }

    /**
     * @returns Study metadata keyed by study ID and version. Only some studies
     * are in it, so use getStudyLabels to list them all.
     */
    public async getStudies(): Promise<Record<string, Record<string, StudyMetadata>>> {
        return await this.fetch("/api/aggregator/studies")
    }

    public async getStudyPeriods(studyId: string): Promise<StudyPeriod[]> {
        const all = await this.getAllStudyPeriods()
        return all.filter(p => p.study === studyId)
    }

    /**
     * Every study that has packages, from /data-packages only, so lists of
     * studies don't depend on the incomplete studies endpoint (see StudyLabel)
     */
    public async getStudyLabels(): Promise<StudyLabel[]> {
        const data = await this.getPackages()
        return data.reduce((prev, cur) => {
            if (!prev.find(s => s.id === cur.study)) {
                prev.push({
                    id   : cur.study,
                    label: humanizeColumnName(cur.study)
                })
            }
            return prev;
        }, [] as StudyLabel[])
    }

    /**
     * @returns All versions of the study, or the one version asked for.
     * Rejects if the aggregator has no metadata for them (most studies, yet).
     */
    public async getStudy(studyId: string): Promise<Record<string, StudyMetadata>>
    public async getStudy(studyId: string, version: string): Promise<StudyMetadata>
    public async getStudy(studyId: string, version?: string): Promise<StudyMetadata | Record<string, StudyMetadata>> {
        const studies = await this.getStudies()
        const study = studies[studyId]
        if (!study) {
            throw new AggregatorError(`Study not found: ${studyId}`)
        }
        if (version !== undefined) {
            const metadata = study[version]
            if (!metadata) {
                throw new AggregatorError(`Study version not found: ${studyId} ${version}`)
            }
            return metadata
        }
        return study
    }

    /**
     * The aggregator does not describe every study, or every version of one.
     * Descriptions don't change between versions, so versions without one get
     * the description of the newest version that has one.
     */
    private async getDescription(
        studyId: string,
        version: string | undefined,
        pick: (study: StudyMetadata, version: string) => string | undefined
    ): Promise<string | undefined> {
        // Most studies aren't in /studies yet: no versions, so no description
        const versions = (await this.getStudies())[studyId] || {}
        const described = Object.keys(versions).filter(v => pick(versions[v], v)).sort()
        const match = version && described.includes(version) ? version : described.pop()
        return match ? pick(versions[match], match)!.trim() : undefined
    }

    public getStudyDescription(studyId: string, version?: string) {
        return this.getDescription(studyId, version, study => study.description)
    }

    /**
     * Packages are described by the study table they come from
     */
    public getPackageDescription(pkg: DataPackage) {
        return this.getDescription(pkg.study, pkg.version, (study, version) => getStudyTable(study, pkg, version)?.description)
    }

    public async getStudyVersions(studyId: string): Promise<string[]> {
        const data = await this.filterPackages({ study: studyId })
        return data.reduce((prev, cur) => {
            if (!prev.find(s => s === cur.version)) {
                prev.push(cur.version)
            }
            return prev;
        }, [] as string[]).sort()
    }

    public async getPackages(): Promise<DataPackage[]> {
        const result: DataPackage[] = await this.fetch("/api/aggregator/data-packages")
        if (!Array.isArray(result)) {
            throw new AggregatorError(`Expected array of data packages but got ${typeof result}`)
        }
        return result;
    }

    /**
     * Fetched on its own rather than picked from the list: the single-package
     * route also corrects column types that the package's data disproves.
     */
    public async getPackage(id: string): Promise<DataPackage|undefined> {
        const pkg = await this.fetch(`/api/aggregator/data-packages/${encodeURIComponent(id)}`)
        if (!pkg?.columns) {
            throw new Error(`Unable to find package with id ${JSON.stringify(id)}`)
        }
        return pkg
    }

    public async filterPackages(props: Partial<DataPackage>): Promise<DataPackage[]> {
        let out = await this.getPackages()
        return filter(out, props)
    }

    public async getLatestPackageId(pkgId: string) {
        const allPackages = await this.getPackages()

        // Taken from the list, like the versions it is compared to below, so
        // column types differ only where the packages do
        const pkg = allPackages.find(p => p.id === pkgId)

        // PACKAGE NOT FOUND
        if (!pkg) {
            return ""
        }

        const allVersions = filter(allPackages, { study: pkg.study, name: pkg.name })

        // PACKAGE VERSION NOT FOUND
        if (!allVersions.some(x => x.version === pkg.version)) {
            return ""
        }

        allVersions.sort((a, b) => b.version.localeCompare(a.version))
        
        for (let i = 0; i < allVersions.length; i++) {
            let current = allVersions[i];
            if (current.version <= pkg.version) {
                return pkg.id; // PACKAGE UP TO DATE
            }

            // if we are here, we have a newer version. Check the structure now
            if (!packageColumnsChanged(current, pkg)) {
                return current.id // UPDATE POSSIBLE
            }
        }

        // PACKAGE UP TO DATE
        return pkg.id;
    }

    public async getPackageJson(pkg: DataPackage): Promise<{ schema: any, data: any[] }> {
        return await this.fetch(
            `/api/aggregator/from-parquet/?s3_path=${
                encodeURIComponent(pkg.s3_path)
            }&last_data_update=${new Date(pkg.last_data_update).valueOf()}`
        ).then(data => {
            if (typeof data === "string" && (data.startsWith("{") || data.startsWith("["))) {
                return JSON.parse(data)
            }
            return data
        })
    }

    public getPackageMetadata(pkg: DataPackage) {
        return {
            total: +pkg.total,
            type : pkg.type || "cube",
            cols : Object.values(pkg.columns)
        }
    }
}

const aggregator = new Aggregator()

export default aggregator

interface AggregatorContextType {
    aggregator: Aggregator
    status    : "connected" | "failed" | "offline" | "loading"
    error     : string | null
}

const AggregatorContext = React.createContext<AggregatorContextType>(null!);

export function AggregatorProvider({ children }: { children: React.ReactNode }) {
    const [status , setStatus ] = React.useState<AggregatorContextType["status"]>("loading");
    const [error  , setError  ] = React.useState<string | null>(null);
    
    React.useEffect(() => {
        aggregator.initialize().then(
            () => {
                setStatus("connected")
            },
            e => {
                setStatus(e.message === "The aggregator API is not enabled" ? "offline" : "failed")
                setError(String(e))
            }
        );
    }, []);

    return (
        <AggregatorContext.Provider value={{ aggregator, status, error }}>
            {children}
        </AggregatorContext.Provider>
    );
}

export function useAggregator() {
    return React.useContext(AggregatorContext);
}