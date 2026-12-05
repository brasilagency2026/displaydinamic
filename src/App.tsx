import { Link, Route, Routes } from "react-router-dom";
import Home from "./pages/Home";
import Customize from "./pages/Customize";
import Order from "./pages/Order";

export default function App() {
  return (
    <div className="app">
      <header className="header">
        <Link to="/" className="brand">
          Display<span>QR</span>
        </Link>
        <nav>
          <a href="/#como-funciona">Como funciona</a>
          <a href="/#modelos">Modelos</a>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/personalizar/:key" element={<Customize />} />
          <Route path="/pedido/:token" element={<Order />} />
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
      <footer className="footer">
        <p>DisplayQR — displays com QR code dinâmico e NFC para o seu negócio.</p>
      </footer>
    </div>
  );
}
