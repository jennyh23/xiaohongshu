import Composer from "./composer";
import { listStyles } from "@/lib/styles";

export default async function HomePage() {
  const styles = await listStyles();
  return <Composer styles={styles} />;
}
