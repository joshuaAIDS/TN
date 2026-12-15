// TNGIS N-Facility order: schools, colleges, hospitals and health centres, then the other offices.
export const FAC_RANK = (k) =>
  /school/i.test(k)
    ? 0
    : /college(?!.*hospital)|universit/i.test(k)
      ? 1
      : /^hospitals?$/i.test(k.trim())
        ? 2
        : /medical college/i.test(k)
          ? 3
          : /district hospital/i.test(k)
            ? 4
            : /primary health/i.test(k)
              ? 5
              : /health/i.test(k)
                ? 6
                : 10;
