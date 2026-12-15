import { Link }           from "react-router-dom"
import { useAuth }        from "../../auth"
import SubscriptionLink   from "../Subscriptions/SubscriptionLink"
import { createViewPage } from "../generic/EndpointViewWrapper"
import ViewThumbnail      from "../Views/ViewThumbnail"
import { app }            from "../../types"
import Terminology        from "../../Terminology"


export default function TagView({ id }: { id?: number }) {

    const { user } = useAuth();

    const canUpdate = user?.permissions.includes("Tags.update")
    const canDelete = user?.permissions.includes("Tags.delete")

    return createViewPage<app.Tag>({
        endpoint    : "/api/tags",
        namePlural  : Terminology.tag.namePlural,
        icon        : <span className="icon material-symbols-outlined color-brand-2">{Terminology.tag.icon}</span>,
        query       : "creator=true&graphs=true&subscriptions=true",
        basePath    : "/tags",
        canUpdate,
        canDelete,
        id,
        renderView  : data => {

            // Sites without local data (HIDE_LOCAL) only see the data slices
            // built on aggregator packages
            const subscriptions = HIDE_LOCAL ? data.subscriptions?.filter(s => s.dataURL) : data.subscriptions

            return <>
            <div className="mt-05">
                <span className="color-muted">Created by: </span>
                <span className="color-brand-2">{ data.creator?.email }</span>
            </div>
            <div className="mt-05 mb-2" style={{ whiteSpace: "pre-wrap" }}>
                <span className="color-muted">Description: </span>{ data.description }
            </div>
            <div className="row gap-2 mt-2 wrap">
                <div className="col col-6 responsive mb-2">
                    <h5><i className="fa-solid fa-chart-pie color-brand-2" /> Graphs</h5>
                    <hr/>
                    { data.graphs?.length ?
                        <>
                            <p className="color-muted">This tag is assigned to the following graphs:</p>
                            <div className="view-browser view-browser-list">
                            { data.graphs.map((v, i) => (
                                <ViewThumbnail key={i} view={v} showDescription={200} />
                            ))}
                            </div>
                        </> :
                        <>
                            <p className="color-brand-2">This tag is not assigned with any graphs</p>
                            <br/>
                            <Link to="/views" className="link">Browse all graphs</Link>
                        </>
                        
                    }
                </div>
                <div className="col col-4 responsive mb-2">
                    <h5>
                        <span className="icon material-symbols-outlined color-brand-2">
                            {Terminology.subscription.icon}
                        </span> {Terminology.subscription.namePlural}
                    </h5>
                    <hr/>
                    { subscriptions?.length ?
                        <>
                            <p className="color-muted">This tag is assigned to the following {Terminology.subscription.namePlural}:</p>
                            <div className="link-list mt-05">
                            { subscriptions.map((s, i) => (
                                // @ts-ignore
                                <SubscriptionLink key={i} request={s} href={"/requests/" + s.id}/>
                            ))}
                            </div>
                        </> :
                        <>
                            <p className="color-brand-2">This tag is not assigned with any {Terminology.subscription.namePlural}</p>
                            { !HIDE_LOCAL && <>
                                <br/>
                                <Link to="/requests" className="link">Browse all {Terminology.subscription.namePlural}</Link>
                            </> }
                        </>
                        
                    }
                </div>
            </div>
        </>
        }
    })
}