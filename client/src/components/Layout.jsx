// Layout components
// these wrap around pages and add the header
import { Outlet } from 'react-router-dom';
import Header from './Header';
import './Layout.css';

// layout
function Layout() {
  return (
    <div className="layout">
      <Header />
      <main className="layout-main">
        <Outlet />
      </main>
    </div>
  );
}

// layout
function LayoutFullscreen() {
  return (
    <div className="layout layout-fullscreen">
      <Header />
      <main className="layout-main layout-main-fullscreen">
        <Outlet />
      </main>
    </div>
  );
}

export default Layout;
export { LayoutFullscreen };
