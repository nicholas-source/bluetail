/** Text that has to be said another way than it's shown, such as a number read digit by digit. */
export const Spoken = ({ children, as }: { children: string; as: string }) => (
  <>
    <span aria-hidden>{children}</span>
    <span className="sr-only">{as}</span>
  </>
);
