import { Config } from "@remotion/cli/config";
Config.setEntryPoint("src/index.ts");
// Só neste ambiente: usa o Chromium já instalado. Em outra máquina o Remotion baixa o próprio.
if (process.env.CHROME_PATH) Config.setBrowserExecutable(process.env.CHROME_PATH);
