"""Joint targets for the yoga clips rendered by render_guides.Studio.

Coordinates are metres. The athlete faces +x when standing, +z is up.
"""
import math
import numpy as np

POSES = ("mountain", "chair", "fold", "tree", "easyseat", "staff", "butterfly",
         "child", "catcow", "sphinx", "bridge", "rest")
SEATED = {"easyseat", "staff", "butterfly"}
FLOOR = {"child", "catcow", "sphinx", "bridge", "rest"}

def xyz(x, y, z):
    return np.array((x, y, z))

def trunk(pose, q):
    hip = xyz(0, 0, 1.0)
    angle = 0.02
    if pose == "chair":
        hip = xyz(-0.20*q, 0, 1-0.32*q)
        angle = 0.05 + 0.46*q
    elif pose == "fold":
        hip = xyz(-0.10*q, 0, 1-0.075*q)
        angle = 2.24*q
    elif pose in SEATED:
        hip = xyz(-0.22, 0, 0.145)
        angle = 0.045-0.04*q
    elif pose in ("catcow","child"):
        hip = xyz(-0.2,0,0.53)
        angle = 1.49 + 0.19*q
        if pose == "child":
            hip += xyz(-0.32*q,0,-0.30*q)
            angle = 1.48+0.21*q
    elif pose == "sphinx":
        hip = xyz(-0.16,0,0.14)
        angle = 1.49-0.48*q
    elif pose in ("rest","bridge"):
        hip = xyz(-0.07,0,0.13)
        angle = -math.pi/2
        if pose == "bridge":
            hip += xyz(0.035*q,0,0.24*q)
            angle -= 0.47*q
    up = xyz(math.sin(angle),0,math.cos(angle))
    front = xyz(math.cos(angle),0,-math.sin(angle))
    return hip, up, front

def leg(pose, side, q, thigh, joint):
    ankle = xyz(0, side*0.12, 0.106)
    pole = xyz(1,0,0)
    if pose == "tree" and side == 1:
        ankle += xyz(0.025*q,-0.164*q,0.32*q)
        pole = xyz(0.38,1,0)
    elif pose in ("easyseat","butterfly"):
        ankle = xyz(0.23+0.08*(pose=="butterfly"), side*(0.055 if pose=="butterfly" else -0.07),0.12)
        pole = xyz(0.2,side,0.26-0.11*q)
    elif pose == "staff":
        ankle = thigh + xyz(0.892,side*0.02,-0.035)
        pole = xyz(0,0,1)
    elif pose in ("catcow","child"):
        knee = xyz(-0.2,side*0.15,0.087)
        return knee, knee+xyz(-0.435,0,0.018)
    elif pose == "bridge":
        ankle = xyz(0.61,side*0.14,0.106)
        pole = xyz(0,0,1)
    elif pose in ("rest","sphinx"):
        direction = 1 if pose=="rest" else -1
        return (thigh+xyz(direction*0.452,side*0.045,-0.01),
                thigh+xyz(direction*0.892,side*0.09,-0.025))
    return joint(thigh,ankle,pole,0.46,0.445), ankle

def arm(pose, side, q, shoulder, hip):
    pole = xyz(-1,side*0.3,0)
    hand = shoulder + xyz(0.03,side*0.065,-0.58)
    if pose == "chair":
        angle = 2.65*q
        hand = shoulder + xyz(0.57*math.sin(angle),side*0.03,-0.57*math.cos(angle))
    elif pose == "fold":
        hand = shoulder + xyz(0.02-0.31*q,side*0.01,-0.57+0.17*q)
    elif pose == "tree":
        hand += xyz(0.18*q,-side*0.20*q,0.55*q)
    elif pose in ("easyseat","butterfly"):
        hand = hip + xyz(0.26,side*(0.34 if pose=="easyseat" else 0.12),0.04)
    elif pose == "staff":
        hand = hip+xyz(0.02,side*0.22,-0.092)
    elif pose in ("child","catcow"):
        hand = xyz(0.29 + (0.17*q if pose=="child" else 0),side*0.18,0.065)
    elif pose == "sphinx":
        elbow = shoulder+xyz(-0.06,0,0.065-shoulder[2])
        return elbow,elbow+xyz(0.29,0,0),pole
    elif pose in ("bridge","rest"):
        hand = shoulder+xyz(0.57,side*0.10,0.065-shoulder[2])
    return None,hand,pole
