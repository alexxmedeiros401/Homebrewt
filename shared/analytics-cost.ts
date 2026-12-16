// Personal credit-based plan. The inputs are a scenario,
// never a live balance or a request to change the team plan.
export function estimateCredits(requests: number, milliseconds: number, bandwidthGB: number,
  otherGBHours: number, deploys: number, spare: number) {
  const credits = requests * 2 / 10000 + 10 * (requests * milliseconds / 3600000 + otherGBHours)
    + bandwidthGB * 20 + deploys * 15;
  return { credits, packs: Math.ceil(Math.max(0, credits - spare) / 500) };
}
