import { Suspense } from "react";
import ShowScreen from "./show";

// /show?id=<TMDB id>. One static page for every show, so it opens offline from the saved copy.
export default function Page() {
  return (
    <Suspense>
      <ShowScreen />
    </Suspense>
  );
}
