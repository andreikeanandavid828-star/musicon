import { NavLink } from 'react-router-dom';

/**
 * @fileoverview Provides sidebar navigation to the library page.
 * @module LibraryButton
 */

/** @returns {React.JSX.Element} A link styled as the library button. */
export default function LibraryButton() {
  return <NavLink to="/library" className="button button--sidebar-gradient">Library</NavLink>;
}
