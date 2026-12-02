import { Footer } from "./components/Footer.js";
import { Header } from "./components/Header.js";
import { Home } from "./pages/Home.js";

export function App() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      <Home />
      <Footer />
    </>
  );
}
