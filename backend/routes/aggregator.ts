import express, { Router }                    from "express"
import { download, proxyMiddleware, request } from "../aggregator"
import { verifyColumnTypes }                  from "../aggregatorColumnTypes"
import { humanizeColumnName }                 from "../DataManager/lib";


export const router: Router = express.Router({ mergeParams: true })


// These are the only paths we recognize and proxy to the aggregator
const AGGREGATOR_PATHS = [
    
    // metadata
    "/metadata/:site/:study/:subscription",
    "/metadata/:site/:study",
    "/metadata/:site",
    "/metadata",

    // chart-data
    // "/chart-data/:subscription_name",

    // study-periods
    "/study-periods/:site/:study",
    "/study-periods/:site",
    "/study-periods",

    // studies
    "/studies/:study",
    "/studies",

    "/static/catalog/icd10",
    "/static/catalog/loinc"
];

router.get(AGGREGATOR_PATHS, proxyMiddleware())

router.get("/from-parquet", download)

router.get("/data-packages"    , proxyMiddleware(
    async (packages: AggregatorPackage[]) => {
        const studies = await getStudies()
        return packages.map(pkg => fixDataPackage(pkg, studies))
    })
)

// TEMPORARY: verifyColumnTypes corrects aggregator types the data disproves
// (see aggregatorColumnTypes.ts). It reads the package's data, so it runs here
// and not for the whole list.
router.get("/data-packages/:id", proxyMiddleware(
    async (pkg: AggregatorPackage) => verifyColumnTypes(
        fixDataPackage(pkg, await getStudies())
    )
))

export default router

/** A data package as the dashboard sends it to the browser (see fixDataPackage) */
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

/** A data package as the aggregator sends it */
export interface AggregatorPackage extends Omit<DataPackage, "columns"> {
    columns: Record<string, AggregatorColumn>
}

/** A column as the aggregator sends it. Older aggregators send only the type */
export interface AggregatorColumn {
    type: string
    distinct_values_count?: number
    label?: string
    description?: string
    details?: string

    /** The label from the study's data dictionary (newer aggregators) */
    display?: string
}

/** A column as the dashboard sends it to the browser */
export interface DataPackageColumn {
    name: string
    dataType: string
    type: string
    label: string
    description: string
    details: string
    distinct_values_count?: number

    /**
     * False if the dashboard should check the type itself: newer aggregators
     * say so with the "unspecified" type, older ones can't be trusted at all
     */
    typeTrusted?: boolean
}

type ColumnMetadata = { description?: string, details?: string, display?: string }

/** Column metadata from the study manifests, by study and version */
export type Studies = Record<string, Record<string, {

    /**
     * By table: the package id (`<study>__<name>__<version>`) on current
     * aggregators, `<study>__<name>` on older ones
     */
    tables?: Record<string, { description?: string, columns?: Record<string, ColumnMetadata> }>
}>>

/** How long the studies are reused before they are loaded again */
const STUDIES_MAX_AGE = 5 * 60 * 1000

let studiesCache: { time: number, studies: Promise<Studies> } | null = null

/**
 * Column metadata for aggregators that only have it in /studies. Newer ones
 * send it with each package (see fixDataPackage). Packages still load if the
 * studies can't, without that metadata, and a failure is retried next time.
 */
function getStudies(): Promise<Studies> {
    if (!studiesCache || Date.now() - studiesCache.time > STUDIES_MAX_AGE) {
        const studies = request("/studies").then(({ response, body }) => {
            if (!response.ok || !body || typeof body !== "object") {
                throw new Error(`Loading the studies failed: ${response.status}`)
            }
            return body as Studies
        })
        const cache = studiesCache = { time: Date.now(), studies }
        studies.catch(error => {
            console.error(error)
            if (studiesCache === cache) studiesCache = null
        })
    }
    return studiesCache.studies.catch(() => ({}))
}

/**
 * Adds what the dashboard needs to each column. The metadata comes from the
 * package itself where the aggregator sends it there (newer aggregators), and
 * from /studies otherwise.
 */
export function fixDataPackage(pkg: AggregatorPackage, studies: Studies): DataPackage {

    const tables   = studies[pkg.study]?.[pkg.version]?.tables;
    const metadata = (tables?.[pkg.id] || tables?.[pkg.study + "__" + pkg.name])?.columns;

    // Newer aggregators mark the types they can't vouch for as "unspecified",
    // so the others can be trusted. Older ones never do, and none can.
    const marksUntrusted = Object.values(pkg.columns).some(col => col.type === "unspecified")

    return {
        ...pkg,
        columns: Object.fromEntries(Object.entries(pkg.columns).map(([name, { display, ...col }]) => {

            const meta = metadata?.[name] || {}

            const column: DataPackageColumn = {
                ...col,

                // Add the name to the object (instead of only using the key)
                name,

                // The dashboard's name for the type the aggregator declares. Name-based
                // corrections are verified separately, for single packages only
                dataType   : col.type === "unspecified" ? "string" : toDashboardDataType(col.type),
                typeTrusted: marksUntrusted && col.type !== "unspecified",

                // Try in this order: data dictionary label, aggregator label,
                // generated humanized name. The browser only gets the label.
                label: display || meta.display || col.label || humanizeColumnName(name),

                description: col.description || meta.description || "",
                details    : col.details     || meta.details     || ""
            }

            return [name, column];
        }))
    };
}

export function toDashboardDataType(type: string): string {

    // Convert aggregator types to dashboard types
    if (type === "year") {
        return "date:YYYY"
    }

    if (type === "month") {
        return "date:YYYY-MM"
    }

    if (type === "week" || type === "day" || type === "date") {
        return "date:YYYY-MM-DD"
    }

    // The dashboard calls all decimal numbers "float"
    if (type === "double" || type === "decimal") {
        return "float"
    }

    return type;
}
