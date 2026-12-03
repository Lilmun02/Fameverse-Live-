// Measure only the covered part of the existing stage; never resize camera media.
export function liveKeyboardOffset(stageBottom,viewportTop,viewportHeight,editing){
  if(!editing||![stageBottom,viewportTop,viewportHeight].every(Number.isFinite)||stageBottom<0||viewportTop<0||viewportHeight<=0)return 0;
  return Math.max(0,Math.round(stageBottom-viewportTop-viewportHeight));
}
