import "./assets/index.css";

import { Head } from "vanilla-bean";

const favicon =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#6b645c" stroke-width="2"><ellipse cx="12" cy="12" rx="6.500" ry="9.500" transform="rotate(35 12 12)"/><path d="M7.500 17.500c4-2.500 1.500-8 9-11"/></svg>',
  );

export default function RootLayout({ children }) {
  return (
    <Fragment>
      <Head>
        <title>Roastery</title>
        <link rel="icon" href={favicon} />
      </Head>
      {children}
    </Fragment>
  );
}
