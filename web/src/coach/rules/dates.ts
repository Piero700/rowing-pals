// Date helpers more than one place needs, in one place.

/** Local midnight of the day `d` falls on. */
export const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());
