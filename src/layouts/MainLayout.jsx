import { Footer } from '../components/common/Footer'
import { Navbar } from '../components/common/Navbar'

/**
 * Primary page layout with persistent top navigation and institutional footer.
 */
export function MainLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA] text-slate-800">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  )
}
