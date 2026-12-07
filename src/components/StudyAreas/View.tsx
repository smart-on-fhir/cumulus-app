import { useAuth }        from "../../auth"
import SubscriptionLink   from "../Subscriptions/SubscriptionLink"
import { createViewPage } from "../generic/EndpointViewWrapper"
import Grid               from "../generic/Grid"
import Markdown           from "../generic/Markdown"
import ViewThumbnail      from "../Views/ViewThumbnail"
import { app }            from "../../types"
import Terminology        from "../../Terminology"


export default function ViewStudyArea({ id }: { id?: number }) {

    const { user } = useAuth();

    return createViewPage<app.StudyArea>({
        basePath  : "/study-areas",
        endpoint  : "/api/study-areas",
        namePlural: Terminology.studyArea.namePlural,
        icon      : <span className="icon material-symbols-outlined color-brand-2">{Terminology.studyArea.icon}</span>,
        canUpdate : user?.permissions.includes("Tags.update"),
        canDelete : user?.permissions.includes("Tags.delete"),
        id,
        renderView: data => {

            const graphs: app.View[] = [];

            data.Subscriptions?.forEach(sub => {
                sub.Views?.forEach(view => {
                    graphs.push(view)
                })
            })
            
            return <>
                <div className="mt-2 mb-1 color-soft">
                    <Markdown>{ data.description }</Markdown>
                </div>

                <div className="row gap-2 mt-2 wrap">
                    <div className="col col-5 mb-2 responsive">
                        <h5>
                            <span className="icon material-symbols-outlined color-brand-2">{Terminology.subscription.icon}</span>
                            <span className="color-muted"> {Terminology.subscription.namePlural}</span>
                        </h5>
                        <hr className="mb-05"/>
                        { data.Subscriptions?.length ? 
                            <div className="link-list">
                                { data.Subscriptions.map((s, i) => (
                                    <SubscriptionLink key={i} request={s} href={"/requests/" + s.id}/>
                                )) }
                            </div> :
                            <p className="color-muted">No {Terminology.subscription.namePlural} attached yet</p>
                        }
                    </div>
                    <div className="col col-10 mb-2 responsive">
                        <h5>
                            <i className="fa-solid fa-chart-pie color-brand-2" />
                            <span className="color-muted"> Graphs</span>
                        </h5>
                        <hr/>
                        { graphs.length ? 
                            <Grid className="view-browser view-browser-column" cols="18em">
                                { graphs.map((g, i) => <ViewThumbnail key={i} view={g} showDescription={200} />) }
                            </Grid> :
                            <p className="color-muted">No graphs attached yet</p>
                        }
                    </div>
                    
                </div>
            </>
        }
    })
}
