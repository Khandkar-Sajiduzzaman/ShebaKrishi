import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import FirstWords from "./components/FirstWords";
import { LangProvider } from "./i18n";

// Run by vite.config.js, never in the browser: the home page's first words as plain HTML, so that a slow phone shows them
// and their links before it has any script. Both languages are written; public/first.js and index.css show the right one.
export default () =>
  ["bn", "en"]
    .map((lang) =>
      renderToStaticMarkup(
        <StaticRouter location="/">
          <LangProvider first={lang}>
            <div lang={lang} className="first-look story-stage text-white">
              <div className="story-view" />
              <div className="story-panel" data-on>
                <FirstWords />
              </div>
            </div>
          </LangProvider>
        </StaticRouter>
      )
    )
    .join("");
