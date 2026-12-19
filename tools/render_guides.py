"""Rebuild the original VYAYAM guide films. Needs NumPy, Pillow, ModernGL/EGL and ffmpeg."""

import argparse
import math
import subprocess
from pathlib import Path

import render_yoga as yoga
import moderngl
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / "app/src/main/assets/guides"
FPS, SECONDS = 30, 6
SIZE = (640, 440)
IDS = ("goblet", "deadlift", "row", "press", "lunge", "carry", "squat", "pushup")
GOAL_IDS = ("deadbug", "plank", "sideplank", "pike", "wallslide", "calfraise",
            "curl", "selfcurl", "curlhold", "wristext", "wristflex")
IDS += GOAL_IDS + ("halo", "swing", "goodmorning", "overheadpress")
TOOLS = {"dbcurl": ("curl", "dumbbell"), "dbpress": ("overheadpress", "dumbbell"),
         "bbcurl": ("curl", "barbell"), "bblift": ("deadlift", "barbell"),
         "bandcurl": ("curl", "band"), "bandpress": ("overheadpress", "band")}
IDS += tuple(TOOLS) + yoga.POSES
SKIN, HAIR = (0.80, 0.53, 0.36), (0.15, 0.13, 0.12)
JERSEY, SHORTS, TRIM = (0.02, 0.39, 0.42), (0.07, 0.13, 0.20), (0.18, 0.90, 0.85)
SHOE, SOLE = (0.84, 0.88, 0.78), (0.27, 0.36, 0.31)
BELL, HANDLE = (0.30, 0.39, 0.33), (0.63, 0.76, 0.48)
X, Y, Z = np.eye(3)
ORIGIN = np.zeros(3)


def v(x, y, z):
    return np.array([x, y, z], dtype=float)


def unit(a):
    return a / max(np.linalg.norm(a), 1e-9)


def basis(axis):
    up = unit(axis)
    side = unit(np.cross(Y if abs(up @ Y) < 0.95 else X, up))
    return np.column_stack((side, np.cross(up, side), up))


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def ramp(time, start, end):
    return ease((time - start) / (end - start))


def lift(time):
    return ramp(time, 0.8, 2.8) - ramp(time, 3.25, 5.5)


def joint(a, b, pole, upper, lower):
    """Two-bone IK, keeping the bend toward the anatomical pole."""
    d = np.linalg.norm(b - a)
    axis = unit(b - a)
    reach = np.clip(d, abs(upper - lower) + 0.0001, upper + lower - 0.0001)
    along = (upper**2 - lower**2 + reach**2) / (2 * reach)
    perpendicular = unit(pole - axis * (pole @ axis))
    return a + axis * along + perpendicular * math.sqrt(max(0, upper**2 - along**2))


def lathe(profile, sectors=28):
    """Elliptic rings (height, front radius, lateral radius) with smooth normals."""
    points = []
    for z, rx, ry in profile:
        for i in range(sectors):
            a = 2 * math.pi * i / sectors
            points.append([rx * math.cos(a), ry * math.sin(a), z])
    triangles = []
    for j in range(len(profile) - 1):
        for i in range(sectors):
            a = j * sectors + i
            b = j * sectors + (i + 1) % sectors
            triangles.extend([(a, b, b + sectors), (a, b + sectors, a + sectors)])
    p = np.array(points)
    t = np.array(triangles)
    face_normals = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    n = np.zeros_like(p)
    for axis in range(3):
        np.add.at(n, t[:, axis], face_normals)
    n /= np.maximum(np.linalg.norm(n, axis=1)[:, None], 1e-9)
    return np.column_stack((p, n))[t.ravel()].astype("f4")


def sphere():
    return lathe(
        [
            (math.sin(a), max(0.001, math.cos(a)), max(0.001, math.cos(a)))
            for a in np.linspace(-math.pi / 2, math.pi / 2, 17)
        ]
    )


VERT = """#version 330
in vec3 point; in vec3 normal;
uniform mat4 model; uniform mat4 camera;
out vec3 n; out vec3 pos;
void main(){ vec4 w=model*vec4(point,1.); pos=w.xyz;
 n=transpose(inverse(mat3(model)))*normal; gl_Position=camera*w; }
"""
FRAG = """#version 330
in vec3 n; in vec3 pos; uniform vec3 color; uniform float floorMode;
out vec4 frag;
void main(){
 vec3 nn=normalize(n); float key=max(0.,dot(nn,normalize(vec3(-.3,-.65,.9))));
 float fill=max(0.,dot(nn,normalize(vec3(.7,.6,.15))));
 vec3 c=color*(.71+.34*key+.12*fill);
 if(floorMode>.5){
   vec2 grid=abs(fract(pos.xy/.5+.5)-.5)/max(fwidth(pos.xy/.5),vec2(.0001));
   float line=1.-min(1.,min(grid.x,grid.y));
   c=mix(color,vec3(.70,.77,.70),line*.38);
   c*=1.-.12*exp(-dot(pos.xy*vec2(1.6,3.),pos.xy*vec2(1.6,3.)));
 }
 frag=vec4(c,1.);
}
"""


class Studio:
    def __init__(self):
        self.ctx = moderngl.create_standalone_context(backend="egl")
        self.shader = self.ctx.program(vertex_shader=VERT, fragment_shader=FRAG)
        self.target = self.ctx.simple_framebuffer(SIZE, components=3, samples=4)
        self.output = self.ctx.simple_framebuffer(SIZE, components=3)
        self.meshes = {}
        self.mesh("round", sphere())
        self.mesh(
            "torso",
            lathe(
                [
                    (-0.02, 0.095, 0.145),
                    (0.04, 0.116, 0.15),
                    (0.14, 0.108, 0.14),
                    (0.31, 0.134, 0.18),
                    (0.40, 0.124, 0.183),
                    (0.445, 0.095, 0.13),
                    (0.47, 0.07, 0.073),
                ]
            ),
        )
        self.mesh(
            "pelvis",
            lathe(
                [
                    (-0.09, 0.084, 0.124),
                    (-0.05, 0.126, 0.156),
                    (0.035, 0.124, 0.15),
                    (0.08, 0.113, 0.144),
                ]
            ),
        )
        self.mesh("band", lathe([(0, 1, 1), (0.04, 1, 1)]))
        self.mesh(
            "bone",
            lathe(
                [
                    (0, 0.78, 0.78),
                    (0.13, 0.98, 0.98),
                    (0.37, 1, 1),
                    (0.78, 0.79, 0.79),
                    (1, 0.67, 0.67),
                ]
            ),
        )
        self.mesh(
            "bell",
            lathe(
                [
                    (-0.142, 0.053, 0.06),
                    (-0.132, 0.084, 0.085),
                    (-0.09, 0.102, 0.102),
                    (-0.045, 0.104, 0.104),
                    (0.006, 0.075, 0.08),
                    (0.018, 0.058, 0.060),
                ]
            ),
        )
        self.mesh(
            "floor",
            np.array(
                [
                    [-20, -20, 0, 0, 0, 1],
                    [20, -20, 0, 0, 0, 1],
                    [20, 20, 0, 0, 0, 1],
                    [-20, -20, 0, 0, 0, 1],
                    [20, 20, 0, 0, 0, 1],
                    [-20, 20, 0, 0, 0, 1],
                ],
                "f4",
            ),
        )
        self.ctx.enable(moderngl.DEPTH_TEST)

    def mesh(self, name, vertices):
        data = self.ctx.buffer(vertices.tobytes())
        self.meshes[name] = self.ctx.vertex_array(
            self.shader, [(data, "3f 3f", "point", "normal")]
        )

    def draw(self, shape, center, axes, color):
        model = np.eye(4)
        model[:3, :3] = axes
        model[:3, 3] = center
        self.shader["model"].write(model.astype("f4").T.tobytes())
        self.shader["color"].value = tuple(color)
        self.meshes[shape].render()

    def oval(self, center, radii, color, orientation=None):
        self.draw(
            "round",
            center,
            (np.eye(3) if orientation is None else orientation) @ np.diag(radii),
            color,
        )

    def limb(self, a, b, r, color):
        axis = b - a
        self.draw("bone", a, basis(axis) @ np.diag((r, r, np.linalg.norm(axis))), color)
        self.oval(a, (r * 0.79,) * 3, color)
        self.oval(b, (r * 0.68,) * 3, color)

    def bell(self, grip, rotation=None):
        if self.tool in ("barbell", "dumbbell"):
            radius = 0.49 if self.tool == "barbell" else 0.12
            self.limb(grip - Y*radius, grip + Y*radius, 0.016, HANDLE)
            for side in (-1, 1):
                plate = 0.14 if self.tool == "barbell" else 0.065
                self.oval(grip + Y*side*radius, (plate, 0.035, plate), SHORTS)
            return
        rotation = np.eye(3) if rotation is None else rotation
        center = grip - rotation @ Z * 0.095
        self.draw("bell", center, rotation, BELL)
        curve = [
            center + v(0, -0.056, 0),
            center + v(0, -0.077, 0.060),
            center + v(0, -0.058, 0.095),
            center + v(0, 0.058, 0.095),
            center + v(0, 0.077, 0.060),
            center + v(0, 0.056, 0),
        ]
        for a, b in zip(curve, curve[1:]):
            self.limb(center + rotation @ (a-center), center + rotation @ (b-center), 0.018, HANDLE)

    def camera(self, mode):
        horizontal = mode in ("press", "pushup", "deadbug", "plank", "sideplank", "pike")
        target = v(0.02, 0, 0.36 if horizontal else 0.86)
        if mode == "row":
            target = v(0.03, 0, 0.75)
        view = unit(v(3.1, -6.4, 1.45) if mode != "carry" else v(6, -3, 1.2))
        if horizontal:
            view = unit(v(1.4, -6, 2.9))
        right = unit(np.cross(Z, view))
        up = np.cross(view, right)
        size = 1.15 if horizontal else 1.04
        if horizontal:
            size = 0.82
        if mode in ("wristext", "wristflex"):
            target, size = v(0.24, -0.06, 0.78), 0.57
            view = unit(v(3, -5, 2.5))
        if mode in ("selfcurl", "curlhold", "curl"):
            target, size = v(0.04, 0, 1.22), 0.66
        if mode == "wallslide":
            view = unit(v(-2, -6, 1.1))
            target, size = v(0, 0, 1.03), 1.11
        if mode == "overheadpress":
            target, size = v(0, 0, 1.07), 1.17
        if mode == "halo":
            view = unit(v(5.8, -3.5, 1.5))
        if mode == "pike":
            target = v(0, 0, 0.57)
        if mode in yoga.POSES:
            if mode in yoga.SEATED:
                target, size, view = v(0.10,0,0.48), 0.64, unit(v(4,-4,2))
            elif mode in yoga.FLOOR:
                target, size, view = v(-0.05,0,0.36), 0.84, unit(v(1.5,-6,2.3))
            elif mode == "tree":
                view = unit(v(6,-2,1))
            right = unit(np.cross(Z, view))
            up = np.cross(view, right)
        rot = np.eye(4)
        rot[:3, :3] = np.array([right, up, view])
        rot[:3, 3] = -rot[:3, :3] @ target
        project = np.diag([1 / (size * SIZE[0] / SIZE[1]), 1 / size, -0.07, 1])
        self.shader["camera"].write((project @ rot).astype("f4").T.tobytes())

    def person(self, mode, t):
        q = lift(t)
        # x faces forward, y runs across the athlete, and z is up.
        hip = v(0, 0, 1.002)
        front, up = X.copy(), Z.copy()
        feet = {j: v(0, j * 0.15, 0.107) for j in (-1, 1)}
        heels = {-1: 0, 1: 0}
        if mode in ("goblet", "squat"):
            hip += v(-0.235 * q, 0, -0.40 * q)
            tilt = 0.07 + 0.53 * q
        elif mode in ("swing", "goodmorning"):
            fold = 1-q if mode == "swing" else q
            hip += v(-0.23*fold, 0, -0.16*fold)
            tilt = 0.04 + 0.95*fold
        elif mode == "deadlift":
            folded = 1 - q
            hip += v(-0.27 * folded, 0, -0.37 * folded)
            tilt = 0.035 + 1.18 * folded
        elif mode == "row":
            hip = v(-0.19, 0, 0.91)
            tilt = 1.03
            feet[-1][0] = -0.31
            feet[1][0] = 0.12
        elif mode == "lunge":
            step = ramp(t, 0.8, 1.55) - ramp(t, 4.8, 5.5)
            down = ramp(t, 1.5, 2.8) - ramp(t, 3.25, 4.85)
            hip += v(-0.17 * step, 0, -0.09 * step - 0.31 * down)
            feet[1] += v(
                -0.64 * step, 0, 0.095 * step + 0.055 * math.sin(math.pi * step)
            )
            heels[1] = 0.78 * step
            tilt = 0.05 + 0.13 * down
        elif mode == "carry":
            for j, start in [(-1, 0.7), (1, 3.2)]:
                march = ramp(t, start, start + 0.75) - ramp(
                    t, start + 1.02, start + 1.8
                )
                feet[j] += v(0.10 * march, 0, 0.22 * march)
            tilt = 0.02
        else:
            tilt = 0
        lateral = Y.copy()
        if mode == "calfraise":
            for j in (-1, 1):
                heels[j] = 0.52*q
                feet[j] += v(0.014*q, 0, 0.074*q)
            hip += v(0.014*q, 0, 0.074*q)
        if mode in ("wristext", "wristflex"):
            hip = v(-0.18, 0, 0.58)
            feet = {j: v(0.23, j*0.16, 0.107) for j in (-1, 1)}
            tilt = 0.40
            self.oval(hip - Z*0.113, (0.22, 0.23, 0.045), SOLE)
            for j in (-1, 1):
                self.limb(hip + v(0, j*0.15, -0.13), v(-0.18, j*0.17, 0.025), 0.034, SOLE)
        if mode == "deadbug":
            hip, up, front = v(-0.12, 0, 0.146), X.copy(), Z.copy()
        elif mode == "plank":
            pitch = 0.12 + 0.12*q
            up = v(math.cos(pitch), 0, math.sin(pitch))
            front = v(math.sin(pitch), 0, -math.cos(pitch))
            feet = {j: v(-0.77, j*0.12, 0.169) for j in (-1, 1)}
            hip = v(-0.77, 0, 0.169) + up*0.86
        elif mode == "sideplank":
            pitch = 0.53 - 0.32*q
            up = v(math.cos(pitch), 0, math.sin(pitch))
            lateral = v(-math.sin(pitch), 0, math.cos(pitch))
            front = -Y
            hip = v(0.35, 0, 0.50) - up*0.455 + lateral*0.02
        elif mode == "pike":
            hip = v(-0.15 + 0.08*q, 0, 0.89 - 0.10*q)
            pitch = -0.68 - 0.20*q
            up = v(math.cos(pitch), 0, math.sin(pitch))
            front = v(math.sin(pitch), 0, -math.cos(pitch))
            feet = {j: v(-0.64, j*0.13, 0.12) for j in (-1, 1)}
        elif mode == "press":
            hip = v(-0.20, 0, 0.145)
            up, front = X.copy(), Z.copy()
            feet = {j: v(-0.80, j * 0.145, 0.105) for j in (-1, 1)}
        elif mode == "pushup":
            pitch = 0.36 - 0.255 * q
            up = v(math.cos(pitch), 0, math.sin(pitch))
            front = v(math.sin(pitch), 0, -math.cos(pitch))
            hip = v(-0.77, 0, 0.175) + 0.855 * up
            feet = {j: v(-0.77, j * 0.12, 0.175) for j in (-1, 1)}
        else:
            up = v(math.sin(tilt), 0, math.cos(tilt))
            front = v(math.cos(tilt), 0, -math.sin(tilt))

        if mode in yoga.POSES:
            hip, up, front = yoga.trunk(mode,q)
        axes = np.column_stack((front, lateral, up))
        self.draw("pelvis", hip, axes, SHORTS)
        self.draw("torso", hip + up * 0.035, axes, JERSEY)
        self.draw("band", hip + up * 0.066, axes @ np.diag((0.12, 0.147, 0.42)), TRIM)
        neck = hip + up * 0.53
        head = hip + up * 0.662 + front * 0.012
        self.oval(neck, (0.061, 0.058, 0.10), SKIN, axes)
        self.oval(head, (0.097, 0.084, 0.125), SKIN, axes)
        self.oval(head + up * 0.058 - front * 0.008, (0.098, 0.085, 0.077), HAIR, axes)
        # Swept hair, tied bun and cyan headband identify the same coach in every view.
        self.oval(head - front*0.092 + up*0.095, (0.068, 0.064, 0.065), HAIR, axes)
        self.oval(head + up*0.045, (0.099, 0.087, 0.015), TRIM, axes)
        for side in (-1, 1):
            brow = head + front*0.084 + lateral*side*0.041 + up*0.036
            self.limb(brow-lateral*0.012, brow+lateral*0.012, 0.004, HAIR)
        self.oval(head + front*0.087 - up*0.035, (0.005,0.019,0.004), (0.48,0.24,0.17), axes)
        for side in (-1, 1):
            self.limb(hip+up*0.425+front*0.079+lateral*side*0.105,
                      hip+up*0.305+front*0.129, 0.009, TRIM)
        self.oval(head + front * 0.088, (0.022, 0.022, 0.026), SKIN, axes)
        for j in (-1, 1):
            self.oval(
                head + front * 0.012 + lateral * j * 0.081, (0.019, 0.014, 0.028), SKIN, axes
            )
            self.oval(
                head + front * 0.083 + lateral * j * 0.04 + up * 0.018,
                (0.004, 0.008, 0.005),
                HAIR,
                axes,
            )
        for j in (-1, 1):
            thigh = hip + lateral * j * 0.092
            ankle = feet[j]
            knee = joint(thigh, ankle, Z if mode == "press" else X, 0.46, 0.445)
            if mode == "deadbug":
                extension = q if j == 1 else 0
                a = extension * 1.15
                knee = thigh + v(-0.46*math.sin(a), 0, 0.46*math.cos(a))
                ankle = knee + v(-0.445*math.cos(0.30*extension), 0, -0.445*math.sin(0.30*extension))
            elif mode == "sideplank":
                knee = v(-0.54, 0, 0.085 + (j+1)*0.065)
                ankle = knee + v(-0.12, 0.41, 0)
            elif mode in ("plank", "pushup"):
                knee = ankle + up * 0.432
            if mode in yoga.POSES:
                knee, ankle = yoga.leg(mode,j,q,thigh,joint)
            self.limb(thigh, knee, 0.087, SKIN)
            self.limb(thigh, thigh + 0.60 * (knee - thigh), 0.097, SHORTS)
            self.limb(knee, ankle, 0.061, SKIN)
            self.limb(ankle + (knee - ankle) * 0.19, ankle, 0.048, SHOE)
            heel = heels[j] if mode not in ("pushup", "plank") else 1.0
            toeDir = v(math.cos(heel), 0, -math.sin(heel))
            footUp = v(math.sin(heel), 0, math.cos(heel))
            shoeAxes = np.column_stack((toeDir, Y, footUp))
            shoe = ankle + toeDir * 0.053 - footUp * 0.042
            self.oval(shoe, (0.128, 0.055, 0.058), SHOE, shoeAxes)
            self.oval(shoe - footUp * 0.032, (0.127, 0.055, 0.023), SOLE, shoeAxes)
            shoulder = hip + up * 0.455 + lateral * j * 0.166
            elbow = None
            if mode == "deadbug":
                a = q * 1.38 if j == -1 else 0
                grip = shoulder + v(0.586*math.sin(a), 0, 0.586*math.cos(a))
                pole = -up
            elif mode in ("plank", "sideplank") and (mode == "plank" or j == -1):
                elbow = v(0.51 if mode == "plank" else 0.38, shoulder[1], 0.055)
                grip = elbow + (X if mode == "plank" else front)*0.28
            elif mode == "sideplank":
                grip = hip + lateral*0.20 + front*0.06
                pole = -front
            elif mode == "pike":
                grip = v(0.66, j*0.19, 0.054)
                pole = -X + j*Y*0.45
            elif mode == "wallslide":
                elbow = v(0.30, j*(0.19+0.04*q), 1.43+0.25*q)
                grip = elbow + v(0.015, j*0.02, 0.28)
            elif mode == "calfraise":
                grip = shoulder + v(0.37, j*0.03, -0.13)
                pole = -Z
            elif mode in ("curl", "selfcurl", "curlhold"):
                a = 0.22 + 1.94*q if mode != "curlhold" else 0.65 + 0.90*ramp(t, 0.3, 1.3) - 0.90*ramp(t, 4.6, 5.6)
                working_elbow = hip + v(0.013, -0.13, 0.16)
                working_hand = working_elbow + v(0.282*math.sin(a), 0.045, -0.282*math.cos(a))
                if mode == "curl" or j == -1:
                    elbow = working_elbow.copy()
                    grip = working_hand.copy()
                    elbow[1], grip[1] = j*0.13, j*(0.055 if mode == "curl" else 0.085)
                    if self.tool:
                        grip[1] = j*0.19
                    if self.tool == "band":
                        self.limb(v(0, j*0.15, 0.025), grip, 0.009, TRIM)
                    elif self.tool == "dumbbell":
                        self.bell(grip)
                    elif j == -1 and mode == "curl":
                        self.bell(grip - Y*grip[1])
                else:
                    grip = working_hand + v(0.008, 0.008, 0.046)
                    pole = -Z
            elif mode in ("wristext", "wristflex"):
                wrist = v(0.32, -0.14, 0.64)
                angle = (-0.40 + q*0.99) if mode == "wristext" else (-0.52 + q*1.22)
                fingers = wrist + v(0.116*math.cos(angle), 0, 0.116*math.sin(angle))
                if j == -1:
                    elbow, grip = wrist - X*0.286, wrist
                    self.limb(wrist, fingers, 0.036, SKIN)
                    # Thumb side identifies the palm-down vs palm-up orientation.
                    self.oval((wrist + fingers)/2 + Y*(0.035 if mode=="wristext" else -0.035), (0.034,0.019,0.016), SKIN)
                else:
                    grip = fingers + v(-0.013, 0.007, 0.035)
                    pole = Y - Z
            elif mode == "halo":
                a = 2*math.pi*ramp(t, 0.8, 5.5)
                radial = v(math.cos(a), math.sin(a), 0)
                tangent = v(-math.sin(a), math.cos(a), 0)
                center = hip + 0.225*radial + Z*(0.49 + 0.19*(1-math.cos(a))/2)
                grip = center + tangent*j*0.05
                pole = lateral*j + Z*(0.3-math.cos(a))
                if j == -1:
                    self.bell(center, np.column_stack((radial, tangent, Z)))
            elif mode == "swing":
                angle = -0.70 + q*2.20
                axis = v(math.cos(angle), 0, math.sin(angle))
                vertical = v(-math.sin(angle), 0, math.cos(angle))
                center = shoulder - lateral*j*0.166 - vertical*0.565
                grip = center + lateral*j*0.045
                pole = -front
                if j == -1:
                    self.bell(center, np.column_stack((axis, Y, vertical)))
            elif mode == "overheadpress" and j == -1:
                grip = shoulder + v(0.12*(1-q), -0.03, 0.04 + 0.54*q)
                pole = -Z + lateral*j*0.6
                if self.tool == "band":
                    self.limb(v(0, -0.15, 0.025), grip, 0.009, TRIM)
                else:
                    self.bell(grip if self.tool else grip + lateral*j*0.045)
            elif mode in ("goblet", "lunge", "goodmorning"):
                grip = hip + up * 0.416 + front * 0.184 + Y * j * 0.066
                pole = -up - front * 0.25
            elif mode == "squat":
                grip = shoulder + front * (0.12 + 0.35 * q) - up * (0.51 - 0.44 * q)
                pole = -up
            elif mode == "deadlift":
                grip = shoulder - Z * 0.57 - Y * j * 0.115 + X * (0.04 + 0.16 * q)
                pole = -X
            elif mode == "row":
                if j == -1:
                    grip = shoulder + v(0.035 - 0.35 * q, 0, -0.565 + 0.38 * q)
                    pole = -X
                else:
                    grip = v(0.49, 0.235, 0.728)
                    pole = -X
            elif mode == "press":
                if j == -1:
                    elbow = shoulder + v(
                        -0.165 * (1 - q), -0.192 * (1 - q), 0.01 + 0.285 * q
                    )
                    grip = elbow + Z * 0.27
                else:
                    grip = hip + v(-0.055, 0.36, -0.085)
                pole = Y * j - up
            elif mode == "pushup":
                grip = v(0.468, j * 0.195, 0.062)
                pole = -X + Y * j * 0.35
            else:
                grip = shoulder + v(0.012, j * 0.066, -0.575)
                if j == 1:
                    grip += X * 0.07 * math.sin(2 * math.pi * t / 3)
                pole = -X
            if mode in yoga.POSES:
                elbow, grip, pole = yoga.arm(mode,j,q,shoulder,hip)
            if elbow is None:
                elbow = joint(shoulder, grip, pole, 0.30, 0.30)
            self.limb(shoulder, elbow, 0.056, SKIN)
            self.limb(shoulder, shoulder + 0.42 * (elbow - shoulder), 0.071, JERSEY)
            self.limb(elbow, grip, 0.044, SKIN)
            if mode == "pushup":
                self.oval(grip + v(0.034, 0, -0.033), (0.080, 0.045, 0.028), SKIN)
            else:
                self.oval(grip, (0.045, 0.033, 0.043), SKIN)
            if j == -1 and mode in ("row", "carry"):
                self.bell(grip)
            if j == -1 and mode == "press":
                # Racked bell rests outside the forearm, with the hand through the handle.
                self.bell(grip + v(0, -0.053, 0))
        if mode in ("goblet", "lunge", "goodmorning"):
            self.bell(hip + up * 0.416 + front * 0.184)
        if mode == "deadlift":
            self.bell(hip + up * 0.455 - Z * 0.57 + X * (0.04 + 0.16 * q))
        if mode in ("wallslide", "calfraise"):
            # A narrow section of the wall keeps the contact points visible.
            wall_x = 0.35 if mode == "wallslide" else 0.42
            self.oval(v(wall_x, 0, 1.04), (0.018, 0.43, 1.08), (0.64, 0.72, 0.68))
        if mode == "row":
            top = v(0.49, 0.245, 0.66)
            self.oval(top, (0.36, 0.146, 0.037), SHORTS)
            for foot in (-0.21, 0.21):
                for side in (-1, 1):
                    self.limb(
                        top + v(foot, side * 0.068, -0.022),
                        top + v(foot * 1.12, side * 0.115, -0.65),
                        0.031,
                        SOLE,
                    )

    def frame(self, mode, t):
        mode, self.tool = TOOLS.get(mode, (mode, None))
        self.target.use()
        self.target.clear(0.91, 0.93, 0.89, 1, depth=1)
        self.camera(mode)
        self.shader["floorMode"].value = 1.0
        self.draw("floor", v(0, 0, -0.005), np.eye(3), (0.905, 0.927, 0.883))
        self.shader["floorMode"].value = 0.0
        self.person(mode, t)
        self.ctx.copy_framebuffer(self.output, self.target)
        return Image.frombytes(
            "RGB", SIZE, self.output.read(components=3, alignment=1)
        ).transpose(Image.Transpose.FLIP_TOP_BOTTOM)


def render(studio, mode):
    proc = subprocess.Popen(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-s",
            f"{SIZE[0]}x{SIZE[1]}",
            "-r",
            str(FPS),
            "-i",
            "-",
            "-an",
            "-c:v",
            "libvpx",
            "-crf",
            "10",
            "-b:v",
            "550k",
            "-g",
            str(FPS // 2),
            "-threads",
            "2",
            "-pix_fmt",
            "yuv420p",
            str(OUT / (mode + ".webm")),
        ],
        stdin=subprocess.PIPE,
    )
    try:
        for frame in range(FPS * SECONDS):
            image = studio.frame(mode, frame / FPS)
            proc.stdin.write(image.tobytes())
            if frame == int(FPS * ({"carry": 1.5, "deadlift": 0.2}.get(mode, 3))):
                image.save(OUT / (mode + ".webp"), quality=87)
    finally:
        proc.stdin.close()
    if proc.wait():
        raise RuntimeError("ffmpeg failed for " + mode)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("exercises", nargs="*")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    studio = Studio()
    for mode in args.exercises or IDS:
        if mode not in IDS:
            raise ValueError(mode)
        render(studio, mode)
        print(mode, flush=True)
