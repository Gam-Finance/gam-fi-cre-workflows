import { cre, Runner } from "@chainlink/cre-sdk";

async function handleEvent(runtime: any, event: any) {
  runtime.log("Event handled");
  return { success: true };
}

const initWorkflow = (configObj: any) => {
  return [
    cre.handler(
      configObj.triggers.collateralDepositEvents,
      handleEvent
    )
  ];
};

export async function main() {
  const runner = await Runner.newRunner({
    configParser: (c) => c,
  });
  await runner.run(initWorkflow);
}
