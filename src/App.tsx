import { Link, Route, Routes, useMatch } from "react-router-dom";
import Home from "./pages/Home";
import Customize from "./pages/Customize";
import Order from "./pages/Order";
import Admin from "./pages/Admin";
import About from "./pages/About";
import Contact from "./pages/Contact";
import Demo from "./pages/Demo";
import WifiGuest from "./pages/WifiGuest";
import LinkPageBuilder from "./pages/LinkPageBuilder";
import LinkPagePublic from "./pages/LinkPagePublic";
import BookingDashboard from "./pages/BookingDashboard";
import BookingPublic from "./pages/BookingPublic";

export default function App() {
  const isPublicLinkPage = Boolean(useMatch("/p/:slug")) || Boolean(useMatch("/agendar/:slug"));

  return (
    <div className="app">
      {!isPublicLinkPage && (
        <header className="header">
          <Link to="/" className="brand">
            Display<span>Já</span>
          </Link>
          <nav>
            <a href="/#como-funciona">Como funciona</a>
            <a href="/#modelos">Modelos</a>
            <Link to="/cartao">Cartão Digital</Link>
            <Link to="/agenda">Agenda</Link>
            <Link to="/quem-somos">Quem somos</Link>
            <Link to="/contato">Contato</Link>
          </nav>
        </header>
      )}
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/personalizar/:key" element={<Customize />} />
          <Route path="/pedido/:token" element={<Order />} />
          <Route path="/cartao" element={<LinkPageBuilder />} />
          <Route path="/cartao/editar/:editToken" element={<LinkPageBuilder />} />
          <Route path="/p/:slug" element={<LinkPagePublic />} />
          <Route path="/agenda" element={<BookingDashboard />} />
          <Route path="/agendar/:slug" element={<BookingPublic />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/quem-somos" element={<About />} />
          <Route path="/contato" element={<Contact />} />
          <Route path="/demo" element={<Demo />} />
          <Route path="/wifi/:slug" element={<WifiGuest />} />
          <Route
            path="*"
            element={
              <section className="container narrow">
                <h1>Página não encontrada</h1>
                <p>
                  <Link to="/">Voltar ao início</Link>
                </p>
              </section>
            }
          />
        </Routes>
      </main>
      {!isPublicLinkPage && (
        <footer className="footer">
          <p>
            DisplayJá — displays com QR code e NFC para o seu negócio.{" "}
            <Link to="/quem-somos">Quem somos</Link> ·{" "}
            <Link to="/contato">Contato</Link>
          </p>
        </footer>
      )}
    </div>
  );
}
