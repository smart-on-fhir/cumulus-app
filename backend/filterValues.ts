/**
 * Filter conditions look like `column:operator` or `column:operator:value`, and
 * the conditions of an OR chain are separated by commas. The frontend escapes
 * `%`, `,` and `:` in values (escapeFilterValue in
 * src/components/Dashboard/chartData.ts), so they can't break the condition.
 */


/** Escapes `%`, `,` and `:`, the same way as the frontend */
export function escapeFilterValue(value: string): string {
    return value.replace(/[%,:]/g, c => encodeURIComponent(c))
}

/**
 * Reads back an escaped value. Only `%25`, `%2C` and `%3A` are decoded, so
 * values from older links, which were not escaped, stay as they are.
 */
export function unescapeFilterValue(value: string): string {
    return value.replace(/%(25|2C|3A)/gi, c => decodeURIComponent(c))
}

/**
 * Splits a condition into its parts and reads back the value. Older links may
 * have colons in values, so everything after the operator is the value.
 */
export function parseFilterCondition(condition: string) {
    const [column, operator = "", ...rest] = condition.split(":")
    return {
        column,
        operator,
        value: rest.length ? unescapeFilterValue(rest.join(":")) : undefined
    }
}
