import { WelcomePage } from "./pages/WelcomePage";
import { MultiPdfPage } from "./pages/MultiPdfPage";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import { SearchPage } from "./pages/SearchPage";
import { ViewerPage } from "./pages/ViewerPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/" element={<HomePage />} />
        <Route
          path="/documents"
          element={<HomePage key="documents" documentsOnly />}
        />
        <Route
          path="/pdfs"
          element={<HomePage key="pdfs" workspaceContent={<MultiPdfPage />} />}
        />
        <Route element={<Layout />}>
          <Route path="/search/:documentId" element={<SearchPage />} />
        </Route>
        <Route path="/viewer/:documentId/:nodeId" element={<ViewerPage />} />
      </Routes>
    </BrowserRouter>
  );
}
