import { useState } from "react"
import { app }      from "../../types"
import Markdown     from "../generic/Markdown"


/** `total` is the package total, shown next to the count column */
export default function ColumnsTable({ cols, total }: { cols?: app.SubscriptionDataColumn[], total?: number })
{
    if (!cols?.length) {
        return <p className="col col-10 color-muted">No data available yet</p>
    }
    return cols.map(col => <ColumnsTableItem key={col.name} col={col} total={col.name === "cnt" ? total : undefined} />)
}

function ColumnsTableItem({ col, total }: { col: app.SubscriptionDataColumn, total?: number })
{
    const [open, setOpen] = useState(false);

    const description = col.description && col.description.toLowerCase() !== col.label.toLowerCase() ?
        col.description :
        "";

    return (
        <div className="row">
            <div className="col-auto center pt-05 pb-05 pr-05 pointer" style={{ width: "2rem", alignSelf: "flex-start" }} onClick={() => setOpen(!open)}>
                <span className="arrow color-muted">{ open ? "▿" : "▹" }</span>
            </div>
            <div className="col pb-05 pt-05" style={{ borderBottom: "1px solid #8882", gap: "0.25rem" }}>
                <div className="row wrap space-between middle pointer" onClick={() => setOpen(!open)}>
                    <div className="fw-600 mr-1 ellipsis color-blue-dark col-auto">{ col.label }</div>
                    { total !== undefined && <div className="col-auto small color-muted">total: { Number(total).toLocaleString() }</div> }
                    { col.distinct_values_count > 0 && <div className="col-auto">
                        <div className="color-soft badge bg-brand-2" data-tooltip={ col.distinct_values_count  + " distinct values" }>{ col.distinct_values_count }</div>
                    </div> }
                    <div className="col" />
                    { description && !open && <div className="col-auto color-muted">{ description }</div> }
                </div>
                { open && <div className="row mb-1">
                    <div className="col" style={{ gap: "0.5rem" }}>
                        { description && <div className="col-auto color-soft">{ description }</div> }
                        { col.details && <div className="color-soft"><Markdown>{ col.details }</Markdown></div> }
                        { (col.type || col.dataType) && <div className="row flex-wrap" style={{ gap: "3rem" }}>
                            { col.type && <div>
                                <span className="color-soft">Server data type:</span>  <span className={col.type}>{ col.type }</span>
                            </div> }
                            { col.dataType && col.dataType !== col.type && <div>
                                <span className="color-soft">Dashboard data type:</span> <span className={col.dataType}>{ col.dataType }</span>
                            </div> }
                        </div> }
                    </div>
                </div> }
            </div>
        </div>
    )
}

