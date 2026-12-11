import { useEffect, useState }       from "react"
import { Link }                      from "react-router-dom"
import { useAuth }                   from "../../auth"
import { app }                       from "../../types"
import Aggregator, { useAggregator } from "../../Aggregator"
import Terminology                   from "../../Terminology"
import { sortBy }                    from "../../utils"
import StudyAreaCard                 from "../StudyAreas/Card"
import Prefetch                      from "../generic/Prefetch"
import Loader                        from "../generic/Loader"
import EventTimeline                 from "../generic/EventTimeline"
import ViewsBrowser                  from "../Views/ViewsBrowser"
import "./home.scss"


export default function Home() {
    return (
        <>
            <title>Cumulus</title>
            <div className="home-page-container">
                <div className={ "home-page" + (HIDE_LOCAL ? " no-local" : "") }>
                    { !HIDE_LOCAL && <StudyAreas /> }
                    <Graphs />
                    { !HIDE_LOCAL && <SubscriptionsAndSites /> }
                    <Timeline />
                </div>
            </div>
        </>
    )
}

function Timeline() {
    return (
        <div className="timeline card">
            <EventTimeline />
        </div>
    )
}

function StudyAreas() {
    const { user } = useAuth();
    const canCreate = user?.permissions.includes("StudyAreas.create")
    return (
        <Prefetch path="/api/study-areas?order=updatedAt:desc">
            { (data: app.StudyArea[]) => {
                if (!data.length) {
                    return <div className="study-areas center card">
                        <div>
                        <p>No Study Areas found in the database.</p>
                        { canCreate && <div className="mt-1 mb-1">
                            <Link to="/study-areas/new" className="link bold color-green">
                                <i className="fa-solid fa-circle-plus" /> Create Study Area
                            </Link>
                        </div> }
                        </div>
                    </div>
                }
                return (
                    <div className="study-areas">
                        { data.map((model, i) => (
                            <StudyAreaCard key={i} model={model} short />
                        ))}
                    </div>
                )
            }}
        </Prefetch>
    )
}

function Graphs() {
    return (
        <div className="graphs-row-wrap card">
            <div className="row middle">
                <h4 className="col">
                    <span className="icon material-symbols-outlined">{Terminology.graph.icon}</span>Latest Graphs
                </h4>
                <Link to="/views/?view=column&group=subscription" className="link fw-600 col-auto">
                    <span className="icon material-symbols-outlined">arrow_circle_right</span>
                    <i className="color-brand-2">Browse All...</i>
                </Link>
            </div>
            <hr/>
            <ViewsBrowser layout="grid" sort="mod-desc" limit={12} minColWidth="13rem" />
        </div>
    )
}

function SubscriptionsAndSites() {
    return <Prefetch path="/api/requests?order=updatedAt:desc&attributes=id,name,description,dataURL">{subscriptions => (
        <div className="pkg-and-sites">
            <UpdateCheck subscriptions={subscriptions} />
            <Subscriptions data={subscriptions.slice(0, 5)} />
            <Sites />
        </div>
    )}</Prefetch>
}

function UpdateCheck({ subscriptions }: { subscriptions: app.Subscription[] }) {

    const { aggregator } = useAggregator()

    const [toUpdate, setToUpdate] = useState(0)
    const [toDelete, setToDelete] = useState(0)

    useEffect(() => {
        
        aggregator.initialize().then(async () => {
            let _toUpdate = 0
            let _toDelete = 0
            for (const sub of subscriptions) {
                if (sub.dataURL) {
                    const id = await Aggregator.getLatestPackageId(sub.dataURL)
                    if (id === "") {
                        _toDelete++
                    }
                    if (id && id !== sub.dataURL) {
                        _toUpdate++
                    }
                }
            }
            setToUpdate(_toUpdate)
            setToDelete(_toDelete)
        }).catch(() => {})
    }, [ aggregator, subscriptions ])

    if (!toDelete && !toUpdate) {
        return null
    }

    return (
        <div className="sync-notes card">
            <table>
                <tbody>
                    { toUpdate > 0 && <tr>
                        <td style={{ width: "1.5em" }}><i className="fas fa-info-circle color-orange" /></td>
                        <td>{toUpdate} {
                            toUpdate > 1 ?
                                Terminology.subscription.namePlural :
                                Terminology.subscription.nameSingular
                            } can be updated to newer version</td>
                    </tr> }
                    { toDelete > 0 && <tr>
                        <td style={{ width: "1.5em" }}><i className="fas fa-times-circle color-red" /></td>
                        <td>{toDelete} {
                            toDelete > 1 ?
                                Terminology.subscription.namePlural + " are" :
                                Terminology.subscription.nameSingular + " is"
                            } connected to data package{toDelete > 1 ? "s" : ""} that no longer exist</td>
                    </tr> }
                </tbody>
            </table>
        </div>
    )
}

function Subscriptions({ data }: { data: app.Subscription[] }) {
    const { user } = useAuth();
    const canCreate = user?.permissions.includes("Subscriptions.create")
    return (
        <div className="card subscriptions">
            <h4>
                <span className="icon material-symbols-outlined">{Terminology.subscription.icon}</span>{Terminology.subscription.namePlural}
            </h4>
            <hr/>
            { data.length ? 
                <>
                    { data.map((item, i) => (
                        <li key={i}>
                            <Link
                                to={`/requests/${ item.id }`}
                                className="link"
                                title={ item.description?.replace(/<.*?>/g, "") }
                            >
                                <span className="icon material-symbols-outlined">{Terminology.subscription.icon}</span>{ item.name }
                            </Link>
                        </li>
                    ))}
                    <Link to="/requests/" className="link fw-600">
                        <span className="icon material-symbols-outlined">arrow_circle_right</span>
                        <i className="color-brand-2">Browse All...</i>
                    </Link>
                </> :
                <div>
                    <p>No {Terminology.subscription.namePlural} found in the database.</p>
                    { canCreate && <div className="center mt-1 mb-1">
                        <Link to="/sites/new" className="link bold color-green">
                            <i className="fa-solid fa-circle-plus" /> Create {Terminology.subscription.nameSingular}
                        </Link>
                    </div> }
                </div>
            }
        </div>
    )
}

function Sites() {

    const { aggregator, status, error: aggregatorError } = useAggregator()

    const [sites  , setSites  ] = useState<any[]>([])
    const [loading, setLoading] = useState(false)
    const [error  , setError  ] = useState<Error | string | null>(null)

    useEffect(() => {    
        if (status === "failed") {
            setError("Failed to connect to the aggregator")
        }
        else if (status === "offline") {
            setError("Aggregator is not enabled")
        }
        else if (aggregatorError) {
            setError(aggregatorError)
        }
        else {
            setLoading(true)
            aggregator.initialize()
            .then(() => aggregator.getSites())
            .then(_sites => sortBy(_sites, "name"))
            .then(_sites => setSites(_sites))
            .finally(() => setLoading(false))
            .catch(setError);
        }
    }, [ aggregator, aggregatorError, status ])


    return (
        <div className="card sites">
            <h4><span className="icon material-symbols-outlined">{Terminology.site.icon}</span>{Terminology.site.namePlural}</h4>
            <hr/>
            { loading ?
                <Loader /> :
                error ?
                    <pre>{ error + "" }</pre> :
                    sites.length === 0 ?
                        "No sites found" :
                        <>
                        { sites.slice(0, 5).map((s, i) => (
                            <li key={i}>
                                <span className="icon material-symbols-outlined">{Terminology.site.icon}</span>
                                <Link
                                    to={`/sites/${ s.id }`}
                                    className="link"
                                    title={ s.description || undefined }
                                >
                                    { s.name }
                                </Link>
                            </li>
                        )) }
                        <Link to="/sites/" className="link fw-600">
                            <span className="icon material-symbols-outlined">arrow_circle_right</span>
                            <i className="color-brand-2">Browse All...</i>
                        </Link>
                        </>

            }
        </div>
    )
}


