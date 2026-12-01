import { expect } from "chai"
import { MAX_AGGREGATOR_FILTER_GROUPS, toAggregatorFilters } from "../../backend/aggregatorFilters"
import { parseFilterCondition, unescapeFilterValue } from "../../backend/filterValues"


describe("toAggregatorFilters", () => {

    it ("returns no filters for no filters", () => {
        expect(toAggregatorFilters([])).to.deep.equal([])
        expect(toAggregatorFilters([""])).to.deep.equal([])
    })

    it ("keeps a single condition", () => {
        expect(toAggregatorFilters(["a:strEq:x"])).to.deep.equal(["a:strEq:x"])
    })

    it ("joins AND-ed filters into one group", () => {
        expect(toAggregatorFilters(["a:strEq:x", "b:strEq:y", "c:isTrue"])).to.deep.equal(["a:strEq:x,b:strEq:y,c:isTrue"])
    })

    it ("splits a single OR chain into one group per condition", () => {
        expect(toAggregatorFilters(["a:strEq:x,a:strEq:y"])).to.deep.equal(["a:strEq:x", "a:strEq:y"])
    })

    it ("distributes OR chains over AND", () => {
        // (a OR b) AND c -> (a AND c) OR (b AND c)
        expect(toAggregatorFilters(["a,b", "c"])).to.deep.equal(["a,c", "b,c"])

        // (a OR b) AND (c OR d) -> ac OR ad OR bc OR bd
        expect(toAggregatorFilters(["a,b", "c,d"])).to.deep.equal(["a,c", "a,d", "b,c", "b,d"])
    })

    it ("ignores empty conditions and chains", () => {
        expect(toAggregatorFilters(["a,,b", "", ",c,"])).to.deep.equal(["a,c", "b,c"])
    })

    it ("rejects filters that would need too many groups", () => {
        // 11 x 10 = 110 groups
        const chain = (n: number) => Array.from({ length: n }, (_, i) => `a:eq:${i}`).join(",")
        expect(() => toAggregatorFilters([chain(11), chain(10)])).to.throw(/too complex/)
        expect(toAggregatorFilters([chain(10), chain(10)])).to.have.length(MAX_AGGREGATOR_FILTER_GROUPS)
    })

    describe("values with commas, colons and percent signs", () => {

        // As the dashboard sends it: escaped once
        const filter = "medication_display:strEq:aspirin (aspirin 81 mg oral tablet%2C chewable)"

        it ("keeps an escaped comma in the value", () => {
            expect(toAggregatorFilters([filter])).to.deep.equal([filter])
        })

        it ("builds the aggregator URL with the value escaped", () => {
            const query = new URLSearchParams({ column: "status" })
            for (const f of toAggregatorFilters([filter, "x:strEq:1%3A2 50%25"])) {
                query.append("filter", f)
            }
            expect(`/data-packages/core__count_medicationrequest_month__005/chart?${query}`).to.equal(
                "/data-packages/core__count_medicationrequest_month__005/chart?column=status" +
                "&filter=medication_display%3AstrEq%3Aaspirin+%28aspirin+81+mg+oral+tablet%252C+chewable%29%2Cx%3AstrEq%3A1%253A2+50%2525"
            )
        })

        it ("escapes unescaped values from older links", () => {
            expect(toAggregatorFilters(["x:strEq:1:2 50%", "y:isTrue"])).to.deep.equal(["x:strEq:1%3A2 50%25,y:isTrue"])
        })
    })
})

describe("filter values", () => {

    it ("decodes only %25, %2C and %3A", () => {
        expect(unescapeFilterValue("a%2Cb%3ac%25d%20e 50%")).to.equal("a,b:c%d%20e 50%")
    })

    it ("parses conditions with and without values", () => {
        expect(parseFilterCondition("a:isTrue")).to.deep.equal({ column: "a", operator: "isTrue", value: undefined })
        expect(parseFilterCondition("a:strEq:x%2Cy")).to.deep.equal({ column: "a", operator: "strEq", value: "x,y" })
    })

    it ("keeps unescaped colons in values from older links", () => {
        expect(parseFilterCondition("a:strEq:1:2")).to.deep.equal({ column: "a", operator: "strEq", value: "1:2" })
    })
})
