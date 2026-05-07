import { useEffect } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Navbar } from './components/Navbar'
import { ToastContainer } from './components/Toast'
import { useAuth } from './store/auth'
import { Home } from './pages/Home'
import { Login } from './pages/Login'
import { Register } from './pages/Register'
import { CategoryPage } from './pages/Category'
import { NewThread } from './pages/NewThread'
import { ThreadPage } from './pages/Thread'
import { Notifications } from './pages/Notifications'
import { Search } from './pages/Search'
import { Profile } from './pages/Profile'
import { UserProfilePage } from './pages/UserProfile'
import { AdminLayout } from './pages/admin/Layout'
import { AdminStats } from './pages/admin/Stats'
import { AdminUsers } from './pages/admin/Users'
import { AdminCategories } from './pages/admin/Categories'
import { AdminModerators } from './pages/admin/Moderators'

export default function App() {
  const { fetchMe } = useAuth()

  useEffect(() => { fetchMe() }, [])

  return (
    <BrowserRouter>
      <div className="layout">
        <Navbar />
        <main className="main-content">
          <div className="container">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/c/:slug" element={<CategoryPage />} />
              <Route path="/c/:slug/new" element={<NewThread />} />
              <Route path="/t/:id" element={<ThreadPage />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/search" element={<Search />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/u/:id" element={<UserProfilePage />} />
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminStats />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="categories" element={<AdminCategories />} />
                <Route path="moderators" element={<AdminModerators />} />
              </Route>
            </Routes>
          </div>
        </main>
        <ToastContainer />
      </div>
    </BrowserRouter>
  )
}
