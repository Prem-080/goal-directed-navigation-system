import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { PageSkeleton } from "./components/PageSkeleton";
import { RequireWorkspace, WorkspaceAuth } from "./components/WorkspaceAuth";

const WelcomePage = lazy(() =>
  import("./pages/WelcomePage").then((module) => ({
    default: module.WelcomePage,
  })),
);
const LoginPage = lazy(() =>
  import("./pages/WelcomePage").then((module) => ({
    default: module.LoginPage,
  })),
);
const HomePage = lazy(() =>
  import("./pages/HomePage").then((module) => ({ default: module.HomePage })),
);
const MultiPdfPage = lazy(() =>
  import("./pages/MultiPdfPage").then((module) => ({
    default: module.MultiPdfPage,
  })),
);
const SearchPage = lazy(() =>
  import("./pages/SearchPage").then((module) => ({
    default: module.SearchPage,
  })),
);
const ViewerPage = lazy(() =>
  import("./pages/ViewerPage").then((module) => ({
    default: module.ViewerPage,
  })),
);

export default function App() {
  return (
    <BrowserRouter>
      <WorkspaceAuth>
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route path="/welcome" element={<WelcomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route element={<RequireWorkspace />}>
              <Route path="/" element={<HomePage />} />
              <Route
                path="/documents"
                element={<HomePage key="documents" documentsOnly />}
              />
              <Route
                path="/pdfs"
                element={
                  <HomePage key="pdfs" workspaceContent={<MultiPdfPage />} />
                }
              />
              <Route element={<Layout />}>
                <Route path="/search/:documentId" element={<SearchPage />} />
              </Route>
              <Route
                path="/viewer/:documentId/:nodeId"
                element={<ViewerPage />}
              />
            </Route>
          </Routes>
        </Suspense>
      </WorkspaceAuth>
    </BrowserRouter>
  );
}
