"""Default painted-sphere launch and recorded stereo playback."""
import json
from pathlib import Path
import numpy as np
import torch
from actuation_study import spin_token
from propulsion_trial import tasks, rotation_ticks
from .interception import options
from .live import run
from .outer_audit import clocks, worker_log
from .outer_trial import render_slot
from .spin_trial import WORLD, STUDENT, TURN, CLOCK, LEAD, VisualSteering, load_timing, load_pursuit
from .benchmark import ROOT

PATHS={'fixed':'spinTilt','horizontal':'varSpinH','vertical':'varSpinV','diagonal':'varSpinD'}


def schedule(seeds, seconds=None, period=None, path=None):
    if path and period is None:
        raise ValueError('Supply --rotation-period in seconds per turn with --rotation-path')
    if period is not None:
        spin=[period,period,2.5]
        spin_token(spin)
    ticks=rotation_ticks(seconds) if seconds is not None else 1355
    if ticks>2000:
        raise ValueError('Use at most 100 seconds per swim')
    panel=[]
    for seed,_,_,mode,water,_ in tasks(seeds,True):
        if period is not None:
            # Vary phase and direction across the four members of a repeat.
            j=len(panel)%4
            seed=(seed & ~(31<<16|2)) | ((((seed>>16)+8*j)%32)<<16) | ((j%2)<<1)
            mode=PATHS[path or 'fixed']
        case=dict(seed=seed,mode=mode,lesson='moving' if mode.startswith('var') else 'fixed',
                  shape=0,water=water,painted=True,blackout=[0,0],limit_ticks=ticks,launcher=True)
        if period is not None:
            case.update(spin=spin)
        panel.append(case)
    if len({t['seed'] for t in panel})!=len(panel):
        raise ValueError('Duplicate scenario. Choose a different starting seed.')
    return panel


def launch(out,seeds,slot,seconds=None,period=None,path=None):
    panel=schedule(seeds,seconds,period,path)
    visual=VisualSteering(TURN,STUDENT)
    clock=load_timing(CLOCK,visual)
    lead=load_pursuit(LEAD,visual)
    print('Painted spheres · intercept ·',len(panel),'swims ·',panel[0]['limit_ticks']/20,'s per swim',flush=True)
    with render_slot(ROOT/'Local'):
        episodes=run(WORLD,out,panel,{'intercept':(STUDENT,lambda *_:options(visual,clock,lead))},slot=slot)
    frames,contacts=clocks(worker_log(out))
    rows=[]
    for e in episodes:
        first,last=int(e['ack'][0]),int(e['ack'][-1])
        t=contacts[last]-frames[first][0] if last in contacts else None
        rows.append(dict(seed=e['seed'],arm=e['arm'],path=e['task']['mode'],first_s=t,
                         error_deg=e.get('error_deg'),marked=e['terminal']=='paint',
                         terminal=e['terminal'],file=Path(e['source']).name))
    hits=sum(r['marked'] for r in rows)
    (out/'interception.json').write_text(json.dumps(dict(controller='intercept',hits=hits,trials=rows),indent=2))
    print(f'Painted first touches {hits}/{len(rows)} · {out}')


def watch(root):
    import tkinter as tk
    from tkinter import ttk
    from PIL import Image, ImageTk
    rows=json.loads((root/'interception.json').read_text())['trials']
    win=tk.Tk()
    win.title('Colony · Painted sphere replay')
    menu=ttk.Combobox(win,state='readonly',width=75,values=[
        f"{r['path']} · {r['seed']} · {r['terminal']}"+
        (f" at {r['first_s']:.2f} s · {r['error_deg']:.1f}°" if r['error_deg'] is not None else '')
        for r in rows])
    menu.pack(fill='x')
    canvas=tk.Label(win)
    canvas.pack()
    frames=None
    timer=None
    def show(index):
        i=int(float(index))
        if frames is None or i>=len(frames):
            return
        canvas.image=ImageTk.PhotoImage(Image.fromarray(np.hstack(frames[i])).resize((768,384)))
        canvas.configure(image=canvas.image)
        label.configure(text=f'{i/20:.2f} s')
    slider=tk.Scale(win,orient='horizontal',showvalue=False,command=show)
    slider.pack(fill='x')
    label=ttk.Label(win)
    label.pack()
    def pause():
        nonlocal timer
        if timer is not None:
            win.after_cancel(timer)
        timer=None
        button.configure(text='Play')
    def advance():
        nonlocal timer
        if slider.get()>=len(frames)-1:
            pause()
            return
        slider.set(slider.get()+1)
        timer=win.after(50,advance)
    def toggle():
        nonlocal timer
        if timer is not None:
            return pause()
        if slider.get()>=len(frames)-1:
            slider.set(0)
        button.configure(text='Pause')
        timer=win.after(50,advance)
    def select(*_):
        nonlocal frames
        pause()
        frames=np.load(root/rows[menu.current()]['file'],mmap_mode='r')
        slider.configure(to=len(frames)-1)
        slider.set(0)
        show(0)
    button=ttk.Button(win,text='Play',command=toggle)
    button.pack()
    menu.bind('<<ComboboxSelected>>',select)
    menu.current(0)
    select()
    win.mainloop()
