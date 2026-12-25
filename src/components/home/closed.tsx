/** Set-up is switched on by us, not by the page. Until then it says so. */
export function Closed() {
  return (
    <section className="panel-home">
      <h2 className="font-display text-h2 font-bold">Not open yet</h2>
      <p className="mt-2 text-pretty">You’ll make your own wallet here. We’re still testing with our own money, so please don’t send any of yours.</p>
    </section>
  );
}
