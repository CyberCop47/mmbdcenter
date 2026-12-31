import { NavigationProgressBar } from "@/components/universal/navigation-progress";

type LoadingScreenProps = {
  title?: string;
  message?: string;
  compact?: boolean;
};

export default function LoadingScreen(_props: LoadingScreenProps) {
  return <NavigationProgressBar />;
}
