import { fullName, repository, source } from "../content/site.js";
import { Brand } from "./Brand.js";

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <Brand />
        <span>
          {fullName}
          <br />
          Open source under Apache License 2.0.
        </span>
        <div className="footerlinks">
          <a href={repository}>GitHub</a>
          <a href={`${source}/LICENSE`}>License</a>
        </div>
      </div>
    </footer>
  );
}
