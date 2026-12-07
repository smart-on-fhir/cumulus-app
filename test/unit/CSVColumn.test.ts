import { expect } from "chai"
import CSVColumn from "../../backend/DataManager/CSVColumn"
import { ColumnMetadata } from "../../backend/DataManager/lib"


describe("CSVColumn", () => {
    
    it ("Using unique name", async () => {
        const col = new CSVColumn("colName")
        expect(col.name).to.equal("colName")
        expect(col.dataType).to.equal("string")
        expect(col.label).to.equal("Col Name")
        expect(col.description).to.equal("")
    })

    it ("Using column metadata", async () => {
        const meta: ColumnMetadata = { dataType: "float", label: "Test Column", description: "desc" }
        const col = new CSVColumn("colName", meta)
        expect(col.name).to.equal("colName")
        expect(col.dataType).to.equal(meta.dataType)
        expect(col.label).to.equal(meta.label)
        expect(col.description).to.equal(meta.description)
    })

    it ("Guesses the type from the name, without a description", async () => {
        const expected: Record<string, string> = {
            end_date    : "date:YYYY-MM-DD",
            cond_week   : "date:YYYY-MM-DD",
            cond_month  : "date:YYYY-MM",
            cond_year   : "date:YYYY",
            age_at_visit: "integer"
        }
        for (const [name, dataType] of Object.entries(expected)) {
            const col = new CSVColumn(name)
            expect(col.dataType, name).to.equal(dataType)
            expect(col.description, name).to.equal("")
        }
        expect(new CSVColumn("cond_month").label).to.equal("Condition Month")
    })
})