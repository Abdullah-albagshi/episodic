import { Suspense } from "react";
import MovieScreen from "./movie";

// /movie?id=<TMDB id>. One static page for every movie, so it opens offline from the saved copy.
export default function Page() {
  return (
    <Suspense>
      <MovieScreen />
    </Suspense>
  );
}
