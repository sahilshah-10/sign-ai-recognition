/**
 * asl.js -- ASL hand sign classifier (v3.2)
 * Uses MediaPipe hand landmarks (21 points) to detect letters A-Z + SPACE
 *
 * Landmark indices:
 *   0=wrist  1-4=thumb(CMC,MCP,IP,tip)  5-8=index(MCP,PIP,DIP,tip)
 *   9-12=middle  13-16=ring  17-20=pinky
 */

const ASL = (() => {

  const DESCRIPTIONS = {
    A: 'Fist, thumb rests against the side (thumb out)',
    B: '4 fingers straight up, thumb folded across palm',
    C: 'Hand curves into a C -- fingers and thumb both curved, facing each other',
    D: 'Index up, other 3 fingers curl to touch thumb tip',
    E: 'All 4 fingers curled/bent forward, thumb tucked underneath',
    F: 'Index+thumb pinch (touching), middle/ring/pinky extended up',
    G: 'Index points sideways, thumb parallel pointing same way',
    H: 'Index and middle both point sideways together (like a sideways peace sign)',
    I: 'Pinky straight up, all others closed',
    J: 'Pinky up -- trace a J (static: pinky up like I)',
    K: 'Index up, middle finger up at an angle, thumb tip touches middle',
    L: 'Index points up, thumb sticks out -- classic L shape',
    M: 'Fold index+middle+ring down over the thumb',
    N: 'Fold index+middle down over the thumb',
    O: 'All fingers and thumb curl to form a round O shape',
    P: 'Hand points down: index points down-forward, thumb out sideways',
    Q: 'Hand points down: index and thumb pinch downward',
    R: 'Index and middle fingers crossed over each other',
    S: 'Fist with thumb wrapped over the front of fingers',
    T: 'Thumb tip pokes up between index and middle fingers',
    U: 'Index and middle up, held together (parallel)',
    V: 'Index and middle up and spread apart -- peace sign',
    W: 'Index, middle, ring spread up (3 fingers)',
    X: 'Index finger hooks/crooks -- bent at the knuckle',
    Y: 'Thumb and pinky both extended out, others folded',
    Z: 'Index points forward/sideways -- trace a Z',
  };

  // ---- Geometry helpers -------------------------------------------------------
  const dist3 = (a, b) => Math.hypot(a.x-b.x, a.y-b.y, (a.z||0)-(b.z||0));
  const dist2 = (a, b) => Math.hypot(a.x-b.x, a.y-b.y);

  // Tip clearly above PIP, PIP above MCP
  function isExtended(lm, tip, pip, mcp) {
    return lm[tip].y < lm[pip].y - 0.012 && lm[pip].y < lm[mcp].y + 0.015;
  }

  // Tip above PIP (loose)
  function isUp(lm, tip, pip) {
    return lm[tip].y < lm[pip].y - 0.005;
  }

  // Tip below PIP (curled)
  function isCurled(lm, tip, pip) {
    return lm[tip].y > lm[pip].y + 0.01;
  }

  // Thumb tip left of its IP joint (right hand mirrored view)
  function isThumbOut(lm) {
    return lm[4].x < lm[3].x - 0.018;
  }

  // Thumb tip above its IP joint
  function isThumbUp(lm) {
    return lm[4].y < lm[3].y - 0.02;
  }

  // ---- Specialised shape detectors --------------------------------------------

  // R: index+middle crossed -- tips converge relative to bases
  function isRCrossed(lm) {
    if (!isUp(lm, 8, 6) || !isUp(lm, 12, 10)) return false;
    if (!isCurled(lm, 16, 14) || !isCurled(lm, 20, 18)) return false;
    const tipSpread  = Math.abs(lm[8].x - lm[12].x);
    const baseSpread = Math.abs(lm[5].x - lm[9].x);
    if (baseSpread < 0.01) return false;
    return (tipSpread / baseSpread) < 0.55 && tipSpread < 0.045;
  }

  // C: fingers partially curved, thumb out, open gap between thumb and index
  function isCShape(lm) {
    if (isExtended(lm, 8, 6, 5))    return false;
    if (isExtended(lm, 12, 10, 9))  return false;
    if (isExtended(lm, 16, 14, 13)) return false;
    if (isExtended(lm, 20, 18, 17)) return false;
    if (lm[8].y > lm[5].y + 0.02)  return false; // index not fully folded
    if (lm[12].y > lm[9].y + 0.02) return false; // middle not fully folded
    if (!isThumbOut(lm)) return false;
    const tiDist = dist3(lm[4], lm[8]);
    return tiDist > 0.08 && tiDist < 0.22;
  }

  // E: all 4 fingertips below PIP, thumb tucked (not out)
  function isEShape(lm) {
    if (!isCurled(lm, 8, 6))   return false;
    if (!isCurled(lm, 12, 10)) return false;
    if (!isCurled(lm, 16, 14)) return false;
    if (!isCurled(lm, 20, 18)) return false;
    if (isThumbOut(lm))        return false;
    return lm[4].y > lm[5].y - 0.03;
  }

  // F: middle/ring/pinky up, index NOT fully up, index tip touches thumb tip
  function isFShape(lm) {
    if (!isUp(lm, 12, 10))       return false;
    if (!isUp(lm, 16, 14))       return false;
    if (!isUp(lm, 20, 18))       return false;
    if (isExtended(lm, 8, 6, 5)) return false;
    return dist3(lm[4], lm[8]) < 0.07;
  }

  // G: index points sideways, thumb out parallel, middle/ring/pinky curled
  function isGShape(lm) {
    if (lm[8].y > lm[0].y) return false;                    // index above wrist
    if (Math.abs(lm[8].x - lm[5].x) < 0.07) return false;  // strong sideways displacement
    if (Math.abs(lm[8].y - lm[5].y) > 0.08) return false;  // roughly horizontal
    if (!isCurled(lm, 12, 10)) return false;
    if (!isCurled(lm, 16, 14)) return false;
    if (!isCurled(lm, 20, 18)) return false;
    if (!isThumbOut(lm)) return false;
    return Math.abs(lm[4].y - lm[8].y) < 0.1;              // thumb parallel to index
  }

  // H: index AND middle both point sideways together
  //    Both tips displaced sideways from their MCPs, both roughly horizontal,
  //    ring and pinky curled, hand held above wrist level
  function isHShape(lm) {
    if (lm[8].y > lm[0].y)  return false; // hand must be held up
    if (lm[12].y > lm[0].y) return false;
    // Both index and middle displaced sideways from their own MCPs
    const indexSideways  = Math.abs(lm[8].x  - lm[5].x) > 0.05;
    const middleSideways = Math.abs(lm[12].x - lm[9].x) > 0.04;
    if (!indexSideways || !middleSideways) return false;
    // Both roughly horizontal (tips not much higher or lower than their MCPs)
    const indexHoriz  = Math.abs(lm[8].y  - lm[5].y) < 0.09;
    const middleHoriz = Math.abs(lm[12].y - lm[9].y) < 0.09;
    if (!indexHoriz || !middleHoriz) return false;
    // Ring and pinky must be curled
    if (!isCurled(lm, 16, 14)) return false;
    if (!isCurled(lm, 20, 18)) return false;
    // Tips should be close together (fingers side by side, not spread)
    return dist2(lm[8], lm[12]) < 0.07;
  }

  // K: index up, middle up at angle, thumb near middle, ring/pinky curled
  function isKShape(lm) {
    if (!isUp(lm, 8, 6))   return false;
    if (!isUp(lm, 12, 10)) return false;
    if (isUp(lm, 16, 14))  return false;
    if (isUp(lm, 20, 18))  return false;
    return dist3(lm[4], lm[12]) < 0.10 || dist3(lm[4], lm[8]) < 0.12;
  }

  // M: all 4 fingers deeply curled over thumb, thumb tucked (not out)
  function isMShape(lm) {
    if (!isCurled(lm, 8, 6))   return false;
    if (!isCurled(lm, 12, 10)) return false;
    if (!isCurled(lm, 16, 14)) return false;
    if (!isCurled(lm, 20, 18)) return false;
    if (isThumbOut(lm)) return false;
    const thumbUnder = lm[4].y > lm[5].y - 0.01;
    const deepCurl = lm[8].y > lm[6].y && lm[12].y > lm[10].y && lm[16].y > lm[14].y;
    return thumbUnder && deepCurl;
  }

  // N: like M but only index+middle deeply curled (ring not as deep)
  function isNShape(lm) {
    if (!isCurled(lm, 8, 6))   return false;
    if (!isCurled(lm, 12, 10)) return false;
    if (!isCurled(lm, 16, 14)) return false;
    if (!isCurled(lm, 20, 18)) return false;
    if (isThumbOut(lm)) return false;
    const indexDeep  = lm[8].y  > lm[6].y;
    const middleDeep = lm[12].y > lm[10].y;
    const ringDeep   = lm[16].y > lm[14].y;
    if (indexDeep && middleDeep && ringDeep) return false; // that's M
    return indexDeep && middleDeep && !ringDeep;
  }

  // O: all fingertips curve to touch thumb, none extended
  function isOShape(lm) {
    if (isExtended(lm, 8, 6, 5))   return false;
    if (isExtended(lm, 12, 10, 9)) return false;
    const tiDist = dist3(lm[4], lm[8]);
    const tmDist = dist3(lm[4], lm[12]);
    if (tiDist > 0.08) return false;
    if (tmDist > 0.10) return false;
    if (isThumbOut(lm) && tiDist > 0.06) return false;
    return true;
  }

  // P: index points downward, thumb out, ring+pinky curled
  function isPShape(lm) {
    if (lm[8].y < lm[5].y + 0.02) return false;
    if (!isThumbOut(lm)) return false;
    if (isUp(lm, 16, 14)) return false;
    if (isUp(lm, 20, 18)) return false;
    return true;
  }

  // Q: index + thumb both point downward, others curled
  function isQShape(lm) {
    if (lm[8].y < lm[5].y + 0.02) return false;
    if (lm[4].y < lm[2].y)        return false;
    if (isUp(lm, 12, 10)) return false;
    if (isUp(lm, 16, 14)) return false;
    if (isUp(lm, 20, 18)) return false;
    return true;
  }

  // T: thumb tip wedges UP between index and middle MCPs, all fingers curled
  function isTShape(lm) {
    if (!isCurled(lm, 8, 6))   return false;
    if (!isCurled(lm, 12, 10)) return false;
    if (!isCurled(lm, 16, 14)) return false;
    if (!isCurled(lm, 20, 18)) return false;
    if (isThumbOut(lm)) return false;
    const thumbAboveMcp = lm[4].y < lm[5].y + 0.02;
    const thumbXMin = Math.min(lm[5].x, lm[9].x) - 0.04;
    const thumbXMax = Math.max(lm[5].x, lm[9].x) + 0.04;
    const thumbBetween = lm[4].x > thumbXMin && lm[4].x < thumbXMax;
    return thumbAboveMcp && thumbBetween;
  }

  // X: index PIP raised, tip NOT above PIP (hooked), others curled
  function isXShape(lm) {
    if (!isCurled(lm, 12, 10)) return false;
    if (!isCurled(lm, 16, 14)) return false;
    if (!isCurled(lm, 20, 18)) return false;
    const pipRaised    = lm[6].y < lm[5].y;
    const tipNotHigh   = lm[8].y > lm[6].y - 0.02;
    const tipNotFolded = lm[8].y < lm[5].y + 0.03;
    return pipRaised && tipNotHigh && tipNotFolded;
  }

  // Z: index pointing roughly horizontal/forward, others curled
  function isZShape(lm) {
    if (!isCurled(lm, 12, 10)) return false;
    if (!isCurled(lm, 16, 14)) return false;
    if (!isCurled(lm, 20, 18)) return false;
    const tipVsMcp = Math.abs(lm[8].y - lm[5].y);
    return tipVsMcp < 0.1 && lm[8].y < lm[5].y + 0.02;
  }

  // ---- Main classifier -------------------------------------------------------
  function classify(lm) {
    if (!lm || lm.length < 21) return null;

    // Extension flags
    const iUp = isExtended(lm, 8,  6,  5);
    const mUp = isExtended(lm, 12, 10, 9);
    const rUp = isExtended(lm, 16, 14, 13);
    const pUp = isExtended(lm, 20, 18, 17);
    const extCount = [iUp, mUp, rUp, pUp].filter(Boolean).length;
    const thumbOut = isThumbOut(lm);
    const thumbUp  = isThumbUp(lm);

    // A and S first -- fist shapes before everything else
    if (!iUp && !mUp && !rUp && !pUp) {
      if (thumbOut)  return 'A';
      if (!thumbUp)  return 'S';
    }

    // H before U/V -- must be checked before the generic 2-finger block
    if (isHShape(lm)) return 'H';

    // Specialised detectors
    if (isRCrossed(lm)) return 'R';
    if (isOShape(lm))   return 'O';
    if (isFShape(lm))   return 'F';
    if (isKShape(lm))   return 'K';
    if (isXShape(lm))   return 'X';
    if (isTShape(lm))   return 'T';
    if (isEShape(lm))   return 'E';
    if (isMShape(lm))   return 'M';
    if (isNShape(lm))   return 'N';
    if (isCShape(lm))   return 'C';
    if (isGShape(lm))   return 'G';
    if (isPShape(lm))   return 'P';
    if (isQShape(lm))   return 'Q';
    if (isZShape(lm))   return 'Z';

    // Generic rules
    const imDist = dist2(lm[8], lm[12]);

    // Open palm = SPACE
    if (extCount === 4 && (thumbOut || thumbUp)) return 'SPACE';

    // One finger up
    if (iUp && !mUp && !rUp && !pUp) {
      if (thumbOut) return 'L';
      return 'D';
    }

    // Pinky only
    if (!iUp && !mUp && !rUp && pUp) {
      if (thumbOut) return 'Y';
      return 'I';
    }

    // Two fingers up (index + middle)
    if (iUp && mUp && !rUp && !pUp) {
      if (imDist > 0.08) return 'V';
      return 'U';
    }

    // Three fingers up
    if (iUp && mUp && rUp && !pUp) return 'W';

    // Four fingers up
    if (iUp && mUp && rUp && pUp) return 'B';

    // J treated same as I (motion sign, no static distinction)
    if (!iUp && !mUp && !rUp && pUp && !thumbOut) return 'J';

    return null;
  }

  function confidence(lm, letter) {
    if (!letter || !lm) return 0;
    return Math.min(dist3(lm[0], lm[9]) * 5.5, 1);
  }

  return { classify, confidence, DESCRIPTIONS };
})();