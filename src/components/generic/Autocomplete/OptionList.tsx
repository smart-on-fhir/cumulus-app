import { ReactNode, RefObject, useEffect, useState } from "react"
import { AutocompleteValue }                           from "./lib"


/** The height of an option in px (see .autocomplete-option) */
export const ROW_HEIGHT = 24

/** How many options fit in the menu (see .autocomplete-list) */
export const VISIBLE_ROWS = 12

/** Options rendered above and below the visible ones, for smooth scrolling */
const OVERSCAN = 6


/** Scrolls the list so that the option at index is visible */
export function scrollToOption(list: HTMLElement | null, index: number) {
    if (!list || index < 0) return
    const top = index * ROW_HEIGHT
    if (top < list.scrollTop) list.scrollTop = top
    else if (top + ROW_HEIGHT > list.scrollTop + list.clientHeight) list.scrollTop = top + ROW_HEIGHT - list.clientHeight
}


/**
 * The scrolling list of options in an autocomplete menu. All of them can be
 * scrolled through, but only the visible ones are rendered, so that tens of
 * thousands stay fast. New items start from the top.
 */
export default function OptionList({
    items,
    list,
    highlighted,
    onHighlight,
    onPick,
    renderOption
}: {
    items       : AutocompleteValue[]
    list        : RefObject<HTMLDivElement | null>
    highlighted : number
    onHighlight : (index: number) => void
    onPick      : (item: AutocompleteValue) => void
    renderOption: (item: AutocompleteValue) => ReactNode
})
{
    const [scrollTop, setScrollTop] = useState(0)

    useEffect(() => {
        setScrollTop(0)
        if (list.current) list.current.scrollTop = 0
    }, [items, list])

    const first = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN)
    const last  = Math.min(items.length, first + VISIBLE_ROWS + OVERSCAN * 2)

    return (
        <div
            className="autocomplete-list"
            ref={ list }
            role="listbox"
            style={ { maxHeight: VISIBLE_ROWS * ROW_HEIGHT } }
            onScroll={ e => setScrollTop(e.currentTarget.scrollTop) }
            // Scrolling with the mouse must not blur the input
            onMouseDown={ e => e.preventDefault() }
        >
            <div style={ { height: items.length * ROW_HEIGHT, position: "relative" } }>
                { items.slice(first, last).map((item, n) => {
                    const i = first + n
                    return (
                        <div
                            key={ i }
                            role="option"
                            aria-selected={ i === highlighted }
                            className={ "autocomplete-option" + (i === highlighted ? " highlighted" : "") }
                            style={ { top: i * ROW_HEIGHT, height: ROW_HEIGHT } }
                            title={ item.value }
                            onMouseDown={ e => { e.preventDefault(); onPick(item) } }
                            onMouseEnter={ () => onHighlight(i) }
                        >
                            { renderOption(item) }
                        </div>
                    )
                }) }
            </div>
        </div>
    )
}
