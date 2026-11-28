import App from "./shell";
import { indiaDay } from "../lib/model";
export const dynamic = "force-dynamic";
export default function Home() {
  return <App initialDay={indiaDay()} />;
}
