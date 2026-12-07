import { DATA_TYPES } from "./dataTypes"
import {
    ColumnMetadata,
    humanizeColumnName,
    keywordToType
} from "./lib"


export default class CSVColumn
{
    /**
     * The name as it appears in the first CSV row
     */
    readonly name: string

    /**
     * Human-readable name
     */
    readonly label: string

    /**
     * Short description
     */
    readonly description: string

    /**
     * The type of data this column is supposed to contain. Used for
     * formatting in the UI
     */
    readonly dataType: keyof typeof DATA_TYPES

    constructor(name: string, metaData?: ColumnMetadata)
    {
        this.name        = name
        this.dataType    = metaData?.dataType || keywordToType(name) || "string"
        this.label       = metaData?.label || humanizeColumnName(name)
        this.description = metaData?.description || ""
    }

    toJSON()
    {
        return {
            name       : this.name,
            label      : this.label,
            description: this.description,
            dataType   : this.dataType
        }
    }
}
