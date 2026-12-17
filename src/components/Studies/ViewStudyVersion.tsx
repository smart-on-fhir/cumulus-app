import { useEffect, useMemo, useState } from "react"
import { useParams, Link }              from "react-router-dom"
import MetaDataList                     from "../generic/MetaDataList"
import TransmissionView                 from "../Subscriptions/TransmissionView"
import { AlertError }                   from "../generic/Alert"
import Loader                           from "../generic/Loader"
import Breadcrumbs                      from "../generic/Breadcrumbs"
import PageHeader                       from "../generic/PageHeader"
import aggregator, { DataPackage, getStudyTable, StudyMetadata } from "../../Aggregator"
import Terminology                      from "../../Terminology"
import { humanizeColumnName }           from "../../utils"


interface Site {
    id  : string
    name: string
}

interface Transmission {
    dataStart: Date
    dataEnd  : Date
    date     : Date
    siteId   : string | number
}

async function load(studyId: string, version: string) {
    const periods  = (await aggregator.getStudyPeriods(studyId)).filter(p => p.version === version)
    const packages = await aggregator.filterPackages({ study: studyId, version })

    // The page works without a description
    const description = await aggregator.getStudyDescription(studyId, version).catch(() => undefined)

    const study = await aggregator.getStudy(studyId, version).catch(() => undefined)

    const sites = periods.map(p => ({
        id  : p.site,
        name: humanizeColumnName(p.site)
    }))

    const transmissions = periods.map(p => ({
        dataStart: new Date(p.earliest_date),
        dataEnd  : new Date(p.latest_date),
        date     : new Date(p.last_data_update),
        siteId   : p.site as any
    }))

    return {
        periods,
        packages,//: uniquePackages,
        description,
        sites,
        transmissions,
        study
    }
}

export default function ViewStudyVersion() {

    const {studyId, version} = useParams()

    const [loading      , setLoading] = useState(true)
    const [error        , setError  ] = useState<Error | string | null>(null)
    // const [periods      , setPeriods] = useState<StudyPeriod[]>([])
    const [sites        , setSites  ] = useState<Site[]>([])
    const [transmissions, setTransmissions] = useState<Transmission[]>([])
    const [packages     , setPackages     ] = useState<DataPackage[]>([])
    const [description  , setDescription  ] = useState<string>()
    const [study        , setStudy        ] = useState<StudyMetadata>()

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const abortController = useMemo(() => new AbortController(), [studyId, version])

    useEffect(() => {
        setError(null)
        setLoading(true)
        load(studyId!, version!)
            .then(result => {
                // setPeriods(result.periods)
                setSites(result.sites)
                setTransmissions(result.transmissions)
                setPackages(result.packages)
                setDescription(result.description)
                setStudy(result.study)
            })
            .catch(setError)
            .finally(() => {
                if (!abortController.signal.aborted) {
                    setLoading(false)
                }
            })

        return () => {
            // Note that aggregator requests are global and are meant to be
            // cached, therefore we don't abort them. We just need to prevent
            // the unmounted component from trying to render when those requests
            // are completed 
            abortController.abort()
        }
    }, [ studyId, abortController, version ])

    if (abortController.signal.aborted) {
        return null
    }

    if (loading) {
        return <Loader msg="Loading..." />
    }

    if (error) {
        return <AlertError>{ error + "" }</AlertError>
    }

    return (
        <div className="container">
            <title>{humanizeColumnName(studyId!)}</title>
            <Breadcrumbs links={[
                { name: "Home"    , href: "/" },
                { name: Terminology.study.namePlural, href: "/studies" },
                { name: humanizeColumnName(studyId!), href: "/studies/" + studyId },
                { name: "Version " + version, href: "/studies/" + studyId + "/" + version },
            ]} />
            <PageHeader
                title={ <>{ humanizeColumnName(studyId!) } <span className="color-muted">/ {version}</span></> }
                icon={Terminology.study.icon}
                description={description}
                markdown />
            <div className="row gap-2 wrap">
                <div className="col col-8 responsive">
                    <h5 className="mt-2">Study Periods <Link className="link fw-400 small" to="summary">Summary prototypes →</Link></h5>
                    <hr className="mb-1" />
                    { transmissions.length ? 
                        // @ts-ignore
                        <TransmissionView sites={ sites } transmissions={ transmissions } /> :
                        <p className="color-muted">Study periods data not available</p>
                    }

                    <h5 className="mt-2">Packages</h5>
                    <hr className="mb-1" />
                    { packages.map((p, i) => {
                        const [, name] = p.id.trim().split("__")
                        const dictionary = study && getStudyTable(study, p, version!);
                        return (
                            <div key={i} className="row pt-05 pb-05 w-100" style={ i > 0 ? { borderTop: "1px solid var(--color-window-bg-soft)" } : {}}>
                                <div className="mr-05 col-auto">
                                    <i className="material-symbols-outlined color-brand-2 fw-600" style={{ fontSize: 20, verticalAlign: "middle" }}>
                                        { p.type === "flat" ? "table" : "deployed_code" }
                                    </i>
                                </div>
                                <div className="col">
                                    <div className="row space-between">
                                        <Link to={`/packages/${p.id}`} className="link fw-600 col">
                                            {humanizeColumnName(name)}
                                        </Link>
                                        <small className="col-auto">
                                            <small className="color-muted small">
                                                { Number(p.total).toLocaleString() }
                                            </small>
                                        </small>
                                    </div>
                                    <div className="row">
                                        <div className="color-muted col col-auto">{dictionary?.description}</div>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>
                <div className="col" style={{ wordBreak: "break-all", minWidth: "16rem", maxWidth: "26rem" }}>
                    <div style={{ position: "sticky", top: "3em" }}>
                        <h5 className="mt-2">Metadata</h5>
                        <hr className="mb-1" />
                        <MetaDataList items={[
                            {
                                icon : Terminology.study.icon,
                                label: Terminology.study.nameSingular,
                                value: <Link className="link" to={`../`}>{ studyId }</Link>
                            },
                            study?.study_owner ? {
                                icon : "badge",
                                label: "Study Author",
                                value: study?.study_owner_display || study?.study_owner || 'Unknown'
                            } : null,
                            {
                                icon : "history",
                                label: "Version",
                                value: version
                            },
                            {
                                icon : Terminology.site.icon,
                                label: Terminology.site.namePlural,
                                value: sites.length.toLocaleString()
                            },
                            {
                                icon : Terminology.dataPackage.icon,
                                label: Terminology.dataPackage.namePlural,
                                value: packages.length.toLocaleString()
                            },
                            {
                                icon : "calculate",
                                label: "Total",
                                value: packages.reduce((prev, cur) => prev + cur.total, 0).toLocaleString()
                            },
                            {
                                icon : "event_available",
                                label: "Last Data Update",
                                value: new Date(packages.map(p => +new Date(p.last_data_update)).sort().pop()!).toDateString()
                            }
                        ].filter(Boolean)} />
                    </div>
                </div>
            </div>
        </div>
    )
}
