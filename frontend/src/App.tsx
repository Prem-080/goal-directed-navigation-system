import { MultiPdfPage } from './pages/MultiPdfPage'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Layout } from './components/Layout'
import { HomePage } from './pages/HomePage'
import { SearchPage } from './pages/SearchPage'
import { ViewerPage } from './pages/ViewerPage'

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/pdfs" element={<MultiPdfPage />} />
          <Route path="/" element={<HomePage />} />
          <Route path="/search/:documentId" element={<SearchPage />} />
          <Route path="/viewer/:documentId/:nodeId" element={<ViewerPage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}
