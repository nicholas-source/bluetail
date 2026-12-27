import type { ReactNode } from "react";
import { BESIDE } from "@/lib/picture";
import site from "@/lib/site.json";
import { AfterCode } from "./after-code";

// What a visitor who was just refused asks next: who needs this, who said no, and what's true today.
// The drawings stand on the same floor as the picture above them: the same doorway, and the same coin at
// every stop, because nobody on the way can change it.

const BRIDGE = "https://bscscan.com/address/0x073c8a225c8cf9d3f9157f5c1a1dbe02407f5720";
const REPORT = "https://www.taipeitimes.com/News/world/archives/2026/09/30/2003865144";

export function How() {
  return (
    <>
      <section id="how" aria-labelledby="how-who" className="how how-night">
        <div className="night">
          <h2 id="how-who">A second phone, just for robbers</h2>
          <div>
            <p className="night-said">
              An estimated three in ten Brazilians <strong>keep a cheap second phone</strong>, known as the robber’s phone.
            </p>
            <p className="mt-4 text-pretty">
              In Portuguese it’s <i lang="pt-BR">celular do ladrão</i>. A software developer in Rio takes his out with him. The phone with all his bank apps on it stays at home.
            </p>
            <p className="night-source">
              The estimate is from the Brazilian Public Security Forum.{" "}
              <a href={REPORT} className="inline-block underline underline-offset-4">
                AFP, September 2026
              </a>
            </p>
          </div>
          <div className="night-phones">
            <Held name="An ordinary wallet" screen="all" place="One to leave at home.">
              Shows everything, and can send everything.
            </Held>
            <Held name={site.name} screen="today" place="One to carry.">
              Shows today’s limit, and can’t send more.
            </Held>
          </div>
          <div className="night-more">
            <p className="how-lede">{site.name} is for people who keep their savings in USDT, on the phone they carry.</p>
            <p>
              Some wallets hide the rest behind a second PIN. You know that PIN, so they can make you use it. A {site.name} phone can’t show the rest, even for
              you: that takes the home key, and it stays at home.
            </p>
          </div>
        </div>
      </section>

      <section id="no" aria-labelledby="how-no" className="how bg-surface">
        <h2 id="how-no">Who said no?</h2>
        <p className="how-lede">NEAR did. This page only asks, and so does the phone.</p>
        <ol className="stops">
          <Stop name="The phone" picture={<Phone />}>
            It signs with its own key. That key can send up to today’s limit, and do nothing else.
          </Stop>
          <Stop name="Our server" picture={<Server />}>
            It passes the payment on exactly as signed. If anything was changed, NEAR refuses it.
          </Stop>
          <Stop name="NEAR" picture={<Door />} wide>
            It checks the key and the limit, every time. The rest of the money is in here, in a confidential balance.
          </Stop>
          <Stop name="BNB Chain" picture={<Landed />}>
            The USDT arrives, from a bridge that pays lots of people.
          </Stop>
        </ol>
        <p className="how-note">The owner sets the limit at home, with a key that was never on the phone.</p>
      </section>

      <section id="two" aria-labelledby="how-two" className="how bg-sky">
        <h2 id="how-two">Why not use two wallets?</h2>
        <p className="how-lede">A small one on the phone and the savings in another. On BNB Chain, anyone can follow the one to the other.</p>
        <div className="trails">
          <Trail name="Two ordinary wallets" stops={["Savings", "The phone’s wallet", "Whoever took the phone"]}>
            Every top-up shows the address of the savings. Look it up, and there’s the balance.
          </Trail>
          <Trail name={site.name} stops={["Savings", "NEAR’s bridge", "Whoever took the phone"]} broken>
            On BscScan the payment comes from the bridge, and doesn’t lead back to the savings.
          </Trail>
        </div>
        <p className="how-note">
          Check it on a payment of your own: take $0.10, then open it on BscScan. Or see{" "}
          <a href={BRIDGE} className="underline underline-offset-4">
            everyone else the bridge pays
          </a>
          . Someone who sees money go in and come out can still make a guess from the time and the amount.
        </p>
      </section>

      <section id="true" aria-labelledby="how-true" className="how bg-surface">
        <h2 id="how-true">What’s true today</h2>
        <div className="mt-8 grid gap-10 beside:grid-cols-2 beside:gap-16">
          <Facts name="Works now">
            <li>The wallet above is real, and so is its USDT. It gives up $0.10 an hour and $0.50 a day at most.</li>
            <li>An owner has made a wallet on a Mac, and an iPhone has paid from it.</li>
            <li>From home, the owner has sent everything out and cancelled a phone. Changing the limit has worked too, so far with test keys.</li>
          </Facts>
          <Facts name="Know before you use it">
            <li>You can’t make your own wallet yet. It works, and it opens once we can show you the terms you’d be signing.</li>
            <li>It protects your money, not you. If they take you to your home key, it can’t help.</li>
            <li>It runs on NEAR’s experimental beta, and nobody has audited it.</li>
            <li>NEAR and our server can see the balance. The phone can’t.</li>
            <li>Whoever keeps the phone gets the limit again each day, until the owner cancels it from home.</li>
          </Facts>
        </div>
        <a href="#top" className="button-quiet mt-12 beside:w-auto beside:px-8">
          Rob it again
        </a>
      </section>
    </>
  );
}

/** What whoever holds the phone sees, and where that phone belongs. */
const Held = ({ name, screen, place, children }: { name: string; screen: "all" | "today"; place: string; children: ReactNode }) => (
  <div className="held" data-screen={screen}>
    <div className="held-phone">
      <AfterCode>
        <picture>
          <source media={BESIDE} srcSet={`/how/${screen}-480.avif 480w, /how/${screen}-654.avif 654w`} sizes="18vw" />
          <img src={`/how/${screen}-480.avif`} width={480} height={991} alt="" loading="lazy" />
        </picture>
      </AfterCode>
    </div>
    <h3 className="font-display text-h2 font-bold">{name}</h3>
    <p className="text-pretty">{children}</p>
    <p className="held-place">{place}</p>
  </div>
);

function Stop({ name, picture, wide, children }: { name: string; picture: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <li className="stop" data-wide={wide || undefined}>
      <div className="stop-picture" aria-hidden>
        {picture}
      </div>
      <div className="stop-words">
        <h3 className="font-display text-h2 font-bold">{name}</h3>
        <p className="mt-1 text-pretty">{children}</p>
      </div>
    </li>
  );
}

/** Drawn on one floor, at y = 240. */
const Drawing = ({ width, children }: { width: number; children: ReactNode }) => (
  <svg viewBox={`0 0 ${width} 240`} className="stop-drawing">
    {children}
  </svg>
);

const Coin = ({ x, y = 208 }: { x: number; y?: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r="32" className="fill-today" />
    <circle r="25.5" fill="none" strokeWidth="1.5" className="stroke-notch" opacity="0.5" />
    <text textAnchor="middle" y="7.5" className="fill-notch font-display text-[1.3125rem] font-bold">
      10¢
    </text>
  </g>
);

const Phone = () => (
  <Drawing width={120}>
    <rect x="3.5" y="13.5" width="113" height="223" rx="22" strokeWidth="7" className="fill-sky stroke-text" />
    <path d="M7 172h106v43a18 18 0 0 1-18 18H25a18 18 0 0 1-18-18Z" className="fill-surface" />
    <rect x="22" y="190" width="76" height="24" rx="7" className="fill-action" />
    <Coin x={60} y={92} />
  </Drawing>
);

const Server = () => (
  <Drawing width={140}>
    <rect x="3.5" y="109.5" width="133" height="127" rx="18" strokeWidth="7" className="fill-surface-tint stroke-text" />
    <Coin x={70} y={173} />
  </Drawing>
);

const Door = () => (
  <Drawing width={290}>
    <path d="M0 240V106a106 106 0 0 1 212 0V240Z" className="fill-room" />
    <clipPath id="how-door">
      <path d="M0 240V106a106 106 0 0 1 212 0V240Z" />
    </clipPath>
    <image href="/how/gold.webp" x="-32" y="108" width="272" height="130" clipPath="url(#how-door)" />
    <Coin x={246} />
  </Drawing>
);

const Landed = () => (
  <Drawing width={220}>
    <Coin x={34} />
    {[108, 152, 196].map((x) => (
      <circle key={x} cx={x} cy="220" r="17.5" fill="none" strokeWidth="5" className="stroke-text" opacity="0.28" />
    ))}
  </Drawing>
);

function Trail({ name, stops, broken = false, children }: { name: string; stops: string[]; broken?: boolean; children: ReactNode }) {
  return (
    <div className="trail">
      <h3 className="font-display text-h2 font-bold">{name}</h3>
      <p className="trail-words text-pretty">{children}</p>
      <ol className="trail-stops" data-broken={broken || undefined}>
        {stops.map((stop) => (
          <li key={stop}>{stop}</li>
        ))}
      </ol>
    </div>
  );
}

const Facts = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <h3 className="font-display text-h2 font-bold">{name}</h3>
    <ul className="known">{children}</ul>
  </div>
);
