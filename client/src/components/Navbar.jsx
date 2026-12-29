import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="navbar">
      <div className="container nav-inner">
        <Link to="/" className="brand">
          Inkwell<span>AI</span>
        </Link>
        <nav className="nav-links">
          <NavLink to="/" end>
            Explore
          </NavLink>
          {user ? (
            <>
              <NavLink to="/dashboard">My Posts</NavLink>
              <NavLink to="/editor" className="btn btn-primary btn-sm">
                Write
              </NavLink>
              <span className="muted hide-sm">Hi, {user.name.split(' ')[0]}</span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login">Login</NavLink>
              <NavLink to="/register" className="btn btn-primary btn-sm">
                Sign up
              </NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
