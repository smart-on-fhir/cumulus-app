import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react"
import { AutocompleteValue, getSuggestions }                  from "./lib"
import OptionList, { scrollToOption, VISIBLE_ROWS }           from "./OptionList"
import "./Autocomplete.scss"


/**
 * A text input that suggests values as you type, but takes any text. The
 * values are loaded the first time it gets the focus, as there can be many and
 * loading them can be slow.
 *
 * All the matches can be scrolled through (see OptionList).
 *
 * The counts are hidden by default: a dedicated endpoint for the values may not
 * return them, so users shouldn't come to expect them yet.
 */
export default function Autocomplete({
    value = "",
    onChange,
    loadValues,
    placeholder,
    showCounts = false
}: {
    value      ?: string
    onChange    : (value: string) => void
    loadValues  : () => Promise<AutocompleteValue[]>
    placeholder?: string
    /** Show how many records have each value */
    showCounts ?: boolean
})
{
    const [values     , setValues     ] = useState<AutocompleteValue[] | null>(null)
    const [error      , setError      ] = useState(false)
    const [open       , setOpen       ] = useState(false)
    const [highlighted, setHighlighted] = useState(-1)

    const list = useRef<HTMLDivElement>(null)

    const { items, prefixCount } = useMemo(() => getSuggestions(values || [], value), [values, value])

    // A new loader means another column: its values are not ours
    useEffect(() => { setValues(null); setError(false) }, [loadValues])

    // New matches start from the top
    useEffect(() => setHighlighted(-1), [items])

    function load() {
        if (values || error) return
        loadValues().then(setValues, () => setError(true))
    }

    function pick(item: AutocompleteValue) {
        onChange(item.value)
        setOpen(false)
    }

    // Moves the highlight, and scrolls it into view
    function highlight(index: number) {
        const i = Math.max(-1, Math.min(index, items.length - 1))
        setHighlighted(i)
        scrollToOption(list.current, i)
    }

    function onKeyDown(e: KeyboardEvent) {
        const moves: Record<string, number> = {
            ArrowDown: 1,
            ArrowUp  : -1,
            PageDown : VISIBLE_ROWS - 1,
            PageUp   : -(VISIBLE_ROWS - 1)
        }
        if (e.key in moves) {
            e.preventDefault()
            setOpen(true)
            highlight(Math.max(highlighted, e.key === "ArrowUp" || e.key === "PageUp" ? 0 : -1) + moves[e.key])
        }
        else if (e.key === "Enter" && open && items[highlighted]) {
            e.preventDefault()
            pick(items[highlighted])
        }
        else if (e.key === "Escape") {
            setOpen(false)
        }
    }

    const query = value.trim()

    return (
        <div className="autocomplete">
            <input
                type="text"
                value={ value }
                placeholder={ placeholder }
                onFocus={ () => { load(); setOpen(true) } }
                onBlur={ () => setOpen(false) }
                onChange={ e => { onChange(e.target.value); setOpen(true) } }
                onKeyDown={ onKeyDown }
                role="combobox"
                aria-expanded={ open }
                aria-autocomplete="list"
            />
            { open && <div className="autocomplete-menu">
                { error ? <div className="autocomplete-note">Couldn't load the values</div> :
                  !values ? <div className="autocomplete-note"><i className="fas fa-circle-notch fa-spin" /> Loading values…</div> :
                  !items.length ? <div className="autocomplete-note">No matching values</div> :
                  <>
                    <div className="autocomplete-note">
                        { !query ? `${items.length.toLocaleString()} values` : <>
                            { prefixCount.toLocaleString() } start with "{ query }"
                            { items.length > prefixCount && `, ${(items.length - prefixCount).toLocaleString()} more contain it` }
                        </> }
                    </div>
                    <OptionList
                        items={ items }
                        list={ list }
                        highlighted={ highlighted }
                        onHighlight={ setHighlighted }
                        onPick={ pick }
                        renderOption={ item => <>
                            <span className="autocomplete-value">{ item.value }</span>
                            { showCounts && <span className="autocomplete-count">{ item.count.toLocaleString() }</span> }
                        </> }
                    />
                  </>
                }
            </div> }
        </div>
    )
}
