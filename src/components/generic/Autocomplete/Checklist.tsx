import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react"
import { AutocompleteValue, getSuggestions }                  from "./lib"
import OptionList, { scrollToOption, VISIBLE_ROWS }           from "./OptionList"
import "./Autocomplete.scss"


/** How many selected values are listed under the input before "+N more" */
const COLLAPSED_CHIPS = 8


/**
 * Like Autocomplete, but picks several values: the menu stays open and every
 * option has a checkbox. What is typed only searches. Enter toggles the
 * highlighted option, or adds the typed text when nothing is highlighted.
 *
 * With nothing typed, the selected values are listed first. That order is kept
 * while the menu is open, so options don't move away when they are toggled.
 *
 * At most `max` values can be selected; then only selected options toggle.
 */
export default function Checklist({
    value = [],
    onChange,
    loadValues,
    placeholder,
    max = Infinity
}: {
    value      ?: string[]
    onChange    : (value: string[]) => void
    loadValues  : () => Promise<AutocompleteValue[]>
    placeholder?: string
    max        ?: number
})
{
    const [values     , setValues     ] = useState<AutocompleteValue[] | null>(null)
    const [error      , setError      ] = useState(false)
    const [open       , setOpen       ] = useState(false)
    const [query      , setQuery      ] = useState("")
    const [highlighted, setHighlighted] = useState(-1)
    const [pinned     , setPinned     ] = useState<string[]>([])
    const [expanded   , setExpanded   ] = useState(false)

    const list = useRef<HTMLDivElement>(null)

    const selected = useMemo(() => new Set(value), [value])
    const full     = value.length >= max

    const items = useMemo(() => {
        const known = values || []

        // Typed values aren't among the loaded ones, but must stay visible
        const knownSet = new Set(known.map(v => v.value))
        const typed = pinned.filter(v => !knownSet.has(v)).map(v => ({ value: v, count: 0 }))

        const { items } = getSuggestions([...known, ...typed], query)
        if (query.trim()) {
            return items
        }

        const pinnedSet = new Set(pinned)
        return [
            ...items.filter(item => pinnedSet.has(item.value)),
            ...items.filter(item => !pinnedSet.has(item.value))
        ]
    }, [values, query, pinned])

    // A new loader means another column: its values are not ours
    useEffect(() => { setValues(null); setError(false) }, [loadValues])

    // New matches start from the top
    useEffect(() => setHighlighted(-1), [items])

    function load() {
        if (values || error) return
        loadValues().then(setValues, () => setError(true))
    }

    function openMenu() {
        load()
        setPinned(value)
        setOpen(true)
    }

    function search(text: string) {
        setQuery(text)
        setPinned(value)
        setOpen(true)
    }

    // All the matches can be selected at once while they fit under max
    const unselectedMatches = query.trim() ? items.filter(item => !selected.has(item.value)) : []
    const canSelectAll = query.trim() !== "" && value.length + unselectedMatches.length <= max
    const allSelected  = canSelectAll && unselectedMatches.length === 0

    function toggleAll() {
        if (allSelected) {
            const matches = new Set(items.map(item => item.value))
            onChange(value.filter(v => !matches.has(v)))
        }
        else {
            onChange([...value, ...unselectedMatches.map(item => item.value)])
        }
    }

    function toggle(item: string) {
        if (selected.has(item)) onChange(value.filter(v => v !== item))
        else if (!full) onChange([...value, item])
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
            if (!open) openMenu()
            highlight(Math.max(highlighted, e.key === "ArrowUp" || e.key === "PageUp" ? 0 : -1) + moves[e.key])
        }
        else if (e.key === "Enter") {
            e.preventDefault()
            if (open && items[highlighted]) {
                toggle(items[highlighted].value)
            }
            else if (query.trim() && !selected.has(query.trim()) && !full) {
                onChange([...value, query.trim()])
                setQuery("")
            }
        }
        else if (e.key === "Backspace" && !query && value.length) {
            onChange(value.slice(0, -1))
        }
        else if (e.key === "Escape") {
            setOpen(false)
        }
    }

    const q = query.trim()
    const chips = expanded ? value : value.slice(0, COLLAPSED_CHIPS)

    // The menu opens over the selected values, which are listed in it anyway
    return (
        <div>
            <div className="autocomplete">
                <input
                    type="text"
                    value={ query }
                    placeholder={ value.length ? "Add values" : placeholder }
                    onFocus={ openMenu }
                    // What was typed only searched, so it would look like a value
                    onBlur={ () => { setOpen(false); setQuery("") } }
                    onChange={ e => search(e.target.value) }
                    onKeyDown={ onKeyDown }
                    role="combobox"
                    aria-expanded={ open }
                    aria-autocomplete="list"
                />
                { open && <div className="autocomplete-menu">
                    { error ? <div className="autocomplete-note">Couldn't load the values</div> :
                      !values ? <div className="autocomplete-note"><i className="fas fa-circle-notch fa-spin" /> Loading values…</div> :
                      !items.length ? <div className="autocomplete-note">No matching values{ q && ", Enter adds it" }</div> :
                      <>
                        <div className="autocomplete-note checklist-note">
                            <span>
                                { full && <b className="color-orange">{ max.toLocaleString() } selected, the most allowed · </b> }
                                { canSelectAll ?
                                    <span className="checklist-all" onMouseDown={ e => { e.preventDefault(); toggleAll() } }>
                                        <i className={ allSelected ? "fa-solid fa-square-check color-blue" : "fa-regular fa-square color-muted" } />
                                        Select all { items.length.toLocaleString() } { items.length === 1 ? "match" : "matches" }
                                    </span> :
                                    <>{ items.length.toLocaleString() } { q ? (items.length === 1 ? "match" : "matches") : (items.length === 1 ? "value" : "values") }</>
                                }
                            </span>
                            { value.length > 0 && <span className="link" onMouseDown={ e => { e.preventDefault(); onChange([]) } }>Clear</span> }
                        </div>
                        <OptionList
                            items={ items }
                            list={ list }
                            highlighted={ highlighted }
                            onHighlight={ setHighlighted }
                            onPick={ item => toggle(item.value) }
                            renderOption={ item => <>
                                <i className={ selected.has(item.value) ? "fa-solid fa-square-check color-blue" : "fa-regular fa-square color-muted" + (full ? " disabled" : "") } />
                                <span className="autocomplete-value">{ item.value }</span>
                            </> }
                        />
                      </>
                    }
                </div> }
            </div>
            { value.length > 0 && <div className="checklist-chips">
                { chips.map(v => (
                    <span key={ v } className="checklist-chip" title={ v }>
                        <span className="autocomplete-value">{ v }</span>
                        <i className="fa-solid fa-xmark" title="Remove" onClick={ () => toggle(v) } />
                    </span>
                )) }
                { value.length > COLLAPSED_CHIPS && <span className="link checklist-more" onClick={ () => setExpanded(!expanded) }>
                    { expanded ? "Show less" : `+${(value.length - COLLAPSED_CHIPS).toLocaleString()} more` }
                </span> }
            </div> }
        </div>
    )
}
