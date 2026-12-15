/** "1 loan", "2 loans"; `many` for irregular plurals. */
export const nOf = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
