// Small DOM helpers shared by the UI modules.
/** getElementById typed as non-null: the ids all come from index.html, so a miss is a bug we want to see as an error on use. */
export function $(id) {
    return document.getElementById(id);
}
