import { app }                                                 from "../../types"
import { assert }                                              from "../../utils"
import { LIST_OPERATORS, NO_VALUE_OPERATORS, TURBO_THRESHOLD } from "./config"


export function isTurbo(primaryData: app.ServerResponses.DataResponse, secondaryData?: app.ServerResponses.StratifiedDataResponse | null) {
    let out = false

    if (!primaryData.stratifier) {
        out = primaryData.data?.[0]?.rows?.length > TURBO_THRESHOLD
    } else {
        out = (primaryData as app.ServerResponses.StratifiedDataResponse).data.some(g => g.rows.length > TURBO_THRESHOLD)
    }

    if (!out && secondaryData) {
        out = secondaryData.data.some(g => g.rows.length > TURBO_THRESHOLD)
    }
    
    return out
}

export function hasRanges(data: app.ServerResponses.DataResponse | null, data2: app.ServerResponses.StratifiedDataResponse | null) {
    return (
        (data?.data?.some(group => group.rows.some(row => row.length >= 4))) ||
        (data2?.data?.some(group => group.rows.some(row => row.length >= 4)))
    );
}

export function validateData(data: any, { column, stratifier }: { column: string, stratifier?: string, filters?: string[] }) {

    type Point = [string | number, number] | [string | number, number, number, number];

    // response data type
    assert(data && typeof data === "object", `Invalid data response received: type "${typeof data}"`)
    
    // column
    assert(data.column === column, `Invalid data response received: Expected the "column" property to equal "${column}".`)

    // stratifier
    if (stratifier) {
        assert(data.stratifier === stratifier, `Invalid data response received: Expected the "stratifier" property to equal "${stratifier}".`)
    }
    
    // totalCount
    assert(typeof data.totalCount === "number", `Invalid data response received: Expected numeric "totalCount" property.`)
    
    // rowCount
    assert(typeof data.rowCount === "number", `Invalid data response received: Expected numeric "rowCount" property.`)

    // filters
    assert(Array.isArray(data.filters), `Invalid data response received: Expected "filters" to be array.`)

    // data
    assert(Array.isArray(data.data), `Invalid data response received: Expected "data" to be array.`)

    // Singular response
    if (!stratifier) {
        assert(data.data.length === 1, `Invalid data response received: Expected the "data" array to contain one entry.`)
        assert(typeof data.data[0] === "object", `Invalid data response received: Expected the "data" array to contain one object.`)
        assert(Array.isArray(data.data[0].rows), `Invalid data response received: Expected data[0].rows to be array.`)
        assert(data.data[0].rows.length === data.rowCount, `Invalid data response received: Expected data[0].rows to have length equal to "rowCount".`)

        data.data[0].rows.forEach((row: Point, i: number) => {
            assert(typeof row[1] === "number", `Invalid data response received: data[0].rows[${i}][1] must be a number`)
            assert(row.length === 2 || typeof row[2] === "number", `Invalid data response received: data[0].rows[${i}][2] must be a number`)
            assert(row.length === 2 || typeof row[3] === "number", `Invalid data response received: data[0].rows[${i}][3] must be a number`)
            if (i > 0 && typeof row[0] === "number") {
                assert(
                    row[0] > data.data[0].rows[i-1][0],
                    `Invalid data response received: Data is not sorted: ${row[0]} > ${data.data[0].rows[i-1][0]}`
                )
            }
        })
    }

    // Stratified response
    else {
        const stratifiers: Record<string, boolean> = {}

        data.data.forEach((group: any, g: number) => {
            assert(group && typeof group === "object", `Invalid data response received: data[${g}] is not an object.`)
            assert(Array.isArray(group.rows), `Invalid data response received: data[${g}].rows is not an array.`)
            assert(!stratifiers[group.stratifier], `Invalid data response received: Duplicate stratifier "${group.stratifier}".`)
            stratifiers[group.stratifier] = true;

            group.rows.forEach((row: Point, i: number) => {
                assert(typeof row[1] === "number", `Invalid data response received: data[${g}].rows[${i}][1] must be a number`)
                assert(row.length === 2 || typeof row[2] === "number", `Invalid data response received: data[${g}].rows[${i}][2] must be a number`)
                assert(row.length === 2 || typeof row[3] === "number", `Invalid data response received: data[${g}].rows[${i}][3] must be a number`)
                if (i > 0 && typeof row[0] === "number") {
                    assert(row[0] >= group.rows[i-1][0], `Invalid data response received: data[${g}].rows is not sorted`)
                }
            })
        })
    }
}

/**
 * Escapes the characters that separate filter conditions (`,`) and their parts
 * (`:`), and `%` itself, so that any value can be sent. The backend reads them
 * back (see backend/filterValues.ts).
 */
export function escapeFilterValue(value: unknown): string {
    return String(value).replace(/[%,:]/g, c => encodeURIComponent(c))
}

/**
 * Converts the filters into the filter parameters of a data request. Filters
 * joined with "or" go into one comma-separated parameter, and each "and"
 * starts a new one. Incomplete filters are skipped.
 *
 * Each filter becomes a list of OR chains that must all be true (one for most
 * filters, one per value for "Not: Is one of"). Filters joined with "or" are
 * combined by joining every chain of one with every chain of the other:
 *
 *     a OR (b AND c)  ->  (a OR b) AND (a OR c)
 */
export function getFilterParams(filters: app.Filter[]): string[] {
    const chains: string[][] = []
    let group: string[][] = []

    filters.forEach(filter => {
        const filterChains = getFilterChains(filter)
        if (!filterChains) {
            return
        }

        if (filter.join === "and" && group.length) {
            chains.push(...group)
            group = []
        }

        group = group.length ?
            group.flatMap(a => filterChains.map(b => [...a, ...b])) :
            filterChains
    })

    chains.push(...group)

    return chains.map(chain => chain.join(","))
}

/** The OR chains that must all be true for a filter, or null if incomplete */
function getFilterChains({ left, operator, right }: app.Filter): string[][] | null {

    // incomplete filter - column or operator not selected yet
    if (!left || !operator) {
        return null
    }

    if (NO_VALUE_OPERATORS.includes(operator)) {
        return [[`${left}:${operator}`]]
    }

    if (LIST_OPERATORS.includes(operator)) {
        const values = (Array.isArray(right.value) ? right.value : []).filter(v => v !== "")

        // incomplete filter - nothing selected
        if (!values.length) {
            return null
        }

        return operator === "strIn" ?
            [values.map(v => `${left}:strEq:${escapeFilterValue(v)}`)] :
            values.map(v => [`${left}:strNotEq:${escapeFilterValue(v)}`])
    }

    // incomplete filter - right.value required but empty
    if (right.value === undefined || right.value === "") {
        return null
    }

    return [[`${left}:${operator}:${escapeFilterValue(right.value)}`]]
}
