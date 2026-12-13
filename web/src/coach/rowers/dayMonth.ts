const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "14 Sep", in UK English whatever the browser's language. */
export const dayMonth = (d: Date): string => `${d.getDate()} ${MONTHS[d.getMonth()]}`;

/** "14 September". */
export const dayMonthLong = (d: Date): string => `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
