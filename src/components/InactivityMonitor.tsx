import { useAuth } from "@/contexts/AuthContext";
import { useInactivityTimeout } from "@/hooks/useInactivityTimeout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function InactivityMonitor() {
  const { isAuthenticated, logout } = useAuth();

  const { showWarning, minutesRemaining, dismissWarning } =
    useInactivityTimeout({
      enabled: isAuthenticated,
      onTimeout: logout,
    });

  if (!isAuthenticated) return null;

  return (
    <AlertDialog open={showWarning} onOpenChange={() => {}}>
      <AlertDialogContent
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Session expiring soon</AlertDialogTitle>
          <AlertDialogDescription>
            You&apos;ll be signed out in {minutesRemaining}{" "}
            {minutesRemaining === 1 ? "minute" : "minutes"} due to inactivity.
            Move your mouse, click, or press a key to stay signed in.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={logout}>Sign out now</AlertDialogCancel>
          <AlertDialogAction onClick={dismissWarning}>
            Stay signed in
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
