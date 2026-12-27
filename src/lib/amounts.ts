/** Two amounts the demo phone may not send, and one it may. Both are over the day's limit, and both are at home, so only the limit can explain a refusal (D-034). */
export const TOO_MUCH = ["5", "1"];
export const ALLOWED = "0.10";
/** What an owner may choose as the day's limit. Small while this is a beta nobody has audited (D-035). */
export const SMALLEST_LIMIT = "0.10";
export const LARGEST_LIMIT = "20";
/** What we ask an owner to keep at home at most, for the same reason. Nobody can enforce it: anyone may pay into an address. */
export const KEEP_UNDER = "20";
/** What sending has cost so far, whatever the amount (E-013). A guide for before; the panel says what really arrived after. */
export const USUAL_FEE = "0.01";
