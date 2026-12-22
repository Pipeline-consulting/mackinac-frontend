
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { Sentry } from "@/lib/sentry";
import { AuthProvider } from "./contexts/AuthContext";
import { InactivityMonitor } from "@/components/InactivityMonitor";
import { SavedFoldersProvider } from "./contexts/SavedFoldersContext";
import { SavedRegulationsProvider } from "./contexts/SavedRegulationsContext";
import { StarredConversationsProvider } from "./contexts/StarredConversationsContext";
import { HighlightsProvider } from "./contexts/HighlightsContext";
import { ProjectsProvider } from "./contexts/ProjectsContext";
import { AskJackProvider } from "./contexts/AskJackContext";
import { ResourcePanelProvider } from "./contexts/ResourcePanelContext";
import { ViewHistoryProvider } from "./contexts/ViewHistoryContext";
import { WorkspaceProvider } from "./contexts/WorkspaceContext";
import { ResourcePanel } from "./components/ResourcePanel";
import { MainLayout } from "./layouts/MainLayout";
import AINotesLayout from "./layouts/AINotesLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { MobileAdvancementRedirect } from "./components/MobileAdvancementRedirect";
import HomePage from "./pages/HomePage";
import ChatPage from "./pages/ChatPage";
import ProjectsPage from "./pages/ProjectsPage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import DocumentEditorPage from "./pages/DocumentEditorPage";
import ResourcePopoutPage from "./pages/ResourcePopoutPage";
import AINotesPage from "./pages/AINotesPage";
import EventDetailPage from "./pages/EventDetailPage";
import AINotesManagementPage from "./pages/AINotesManagementPage";

import SourceDetailsPage from "./pages/SourceDetailsPage";
import AgentsPage from "./pages/AgentsPage";
import HistoryPage from "./pages/HistoryPage";
import { RegulationDetailsRoute } from "./pages/RegulationDetailsPage";
import SettingsPage from "./pages/SettingsPage";
import FeedbackPage from "./pages/FeedbackPage";
import IdeasPage from "./pages/IdeasPage";
import LoginPage from "./pages/LoginPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import SetupAccountPage from "./pages/SetupAccountPage";
import NotFound from "./pages/NotFound";
import ArchivePage from "./pages/ArchivePage";
import StylePage from "./pages/StylePage";
import FeedPage from "./pages/FeedPage";
import BillBackfillPage from "./pages/BillBackfillPage";
import BillSyncRunsPage from "./pages/BillSyncRunsPage";
import OTPVerificationPage from "./pages/OTPVerificationPage";
import ExpertResponsePage from "./pages/ExpertResponsePage";
import MyBillsPage from "./pages/MyBillsPage";
import ChromeExtensionPrivacyPolicyPage from "./pages/ChromeExtensionPrivacyPolicyPage";

const queryClient = new QueryClient();
const SentryRoutes = Sentry.withSentryReactRouterV6Routing(Routes);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
          <InactivityMonitor />
          <WorkspaceProvider>
            <ViewHistoryProvider>
              <StarredConversationsProvider>
              <SavedFoldersProvider>
                <SavedRegulationsProvider>
                  <HighlightsProvider>
                    <ProjectsProvider>
                      <ResourcePanelProvider>
                        <AskJackProvider>
                        <ResourcePanel />
                        <SentryRoutes>
                        <Route path="/login" element={<LoginPage />} />
                        <Route path="/reset-password" element={<ResetPasswordPage />} />
                        <Route path="/setup-account" element={<SetupAccountPage />} />
                        <Route path="/verify-otp" element={<OTPVerificationPage />} />
                        <Route
                          path="/expert-response"
                          element={<ExpertResponsePage />}
                        />
                        <Route
                          path="/privacy/mackinac-notes"
                          element={<ChromeExtensionPrivacyPolicyPage />}
                        />
                        <Route path="/" element={<MainLayout />}>
                          <Route index element={<MobileAdvancementRedirect><ChatPage /></MobileAdvancementRedirect>} />
                          <Route path="library" element={<HomePage />} />
                          {/* Same element tree as the index route, so moving between / and /chat
                              keeps the chat page, and an answer it is streaming (PIP-1665). */}
                          <Route path="chat" element={<MobileAdvancementRedirect enabled={false}><ChatPage /></MobileAdvancementRedirect>} />
                          
                          <Route path="sources/:id" element={<SourceDetailsPage />} />
                          <Route path="agents" element={
                            <ProtectedRoute requiredRole="Admin">
                              <AgentsPage />
                            </ProtectedRoute>
                          } />
                          <Route path="agents/:id" element={
                            <ProtectedRoute requiredRole="Admin">
                              <AgentsPage />
                            </ProtectedRoute>
                          } />
                          <Route path="projects" element={<ProjectsPage />} />
                          <Route path="projects/:projectId" element={<ProjectDetailPage />} />
                          <Route path="projects/:projectId/documents/:documentId" element={<DocumentEditorPage />} />
                          <Route path="projects/:projectId/resource-popout" element={<ResourcePopoutPage />} />
                          <Route path="history" element={<HistoryPage />} />
                          <Route path="regulation/:id" element={<RegulationDetailsRoute />} />
                          <Route path="feedback" element={
                            <ProtectedRoute requiredRole="Admin">
                              <FeedbackPage />
                            </ProtectedRoute>
                          } />
                          <Route path="settings" element={<SettingsPage />} />
                          <Route path="ideas" element={<IdeasPage />} />
                          <Route path="feed" element={
                            <ProtectedRoute requireBillTracker>
                              <FeedPage />
                            </ProtectedRoute>
                          } />
                          <Route path="feed/backfill" element={
                            <ProtectedRoute requireBillTracker>
                              <BillBackfillPage />
                            </ProtectedRoute>
                          } />
                          <Route path="feed/sync" element={
                            <ProtectedRoute requireBillTracker>
                              <BillSyncRunsPage />
                            </ProtectedRoute>
                          } />
                          <Route path="my-bills" element={
                            <ProtectedRoute requireBillTracker>
                              <MyBillsPage />
                            </ProtectedRoute>
                          } />
                          <Route path="archive/:archiveId" element={<ArchivePage />} />
                          <Route path="ai-notes-management" element={<AINotesManagementPage />} />
                          <Route path="style" element={<StylePage />} />
                        </Route>
                        {/* AI Notes with standalone mobile layout */}
                        <Route path="/ai-notes" element={<AINotesLayout />}>
                          <Route index element={<AINotesPage />} />
                          <Route path=":eventId" element={<EventDetailPage />} />
                        </Route>
                        <Route path="*" element={<NotFound />} />
                        </SentryRoutes>
                        </AskJackProvider>
                      </ResourcePanelProvider>
                    </ProjectsProvider>
                  </HighlightsProvider>
                </SavedRegulationsProvider>
              </SavedFoldersProvider>
              </StarredConversationsProvider>
            </ViewHistoryProvider>
          </WorkspaceProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
