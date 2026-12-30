"""Sensor-side flight instruments. Follow live.json or replay full trial traces."""
from control_budget import CONTROL_BUDGET_MS
import argparse
import base64
import numpy as np
import json
from pathlib import Path

BG,PANEL,FG,MUTED = '#081923','#102833','#ebf7f6','#90b3c2'
AQUA,GOLD,PINK = '#53e8cc','#ffd47f','#ff9480'


def snapshots(root):
    path = root/'swims.jsonl'
    if not path.exists():
        return {}
    records = [json.loads(s) for s in path.read_text().splitlines() if s]
    return {f"{x['arm']}   {x['path']}   {'torus' if x['shape'] else 'sphere'}   {x['seed']}":
            root/f"{x['seed']}-{x['arm']}.json" for x in records}


def eye_outline(box,vision):
    # Replay stores the raw warped eyes. The detector works on rectified
    # coordinates, so a circle must be reprojected before overlay.
    x,y,r = box
    angle = np.linspace(0.,2*np.pi,97)
    points = np.stack([x+r*np.cos(angle),y+r*np.sin(angle)],1)
    inside = ((points>=0.)&(points<=255.)).all(1)
    if vision and vision.mode=='warped':
        from projection import rectilinear_uv_to_retinal_uv
        points = rectilinear_uv_to_retinal_uv((points+.5)/256.,vision)*256.-.5
    segments = np.split(points,np.where(inside[1:]!=inside[:-1])[0]+1)
    return [s for s in segments if len(s)>1 and ((s[0]>=0.)&(s[0]<=255.)).all()]


class Deck:
    def __init__(self,window,root):
        # Headless camera overlays and HTML replays do not require Tcl/Tk.
        import tkinter as tk
        from tkinter import ttk
        self.photo_image = tk.PhotoImage
        self.window,self.root = window,root
        window.title('Colony   /   Interception')
        window.configure(bg=BG)
        window.resizable(False,False)
        bar = tk.Frame(window,bg=BG)
        bar.pack(fill='x',padx=22,pady=(14,3))
        self.menu = ttk.Combobox(bar,width=48,state='readonly')
        self.menu.pack(side='left')
        self.menu.bind('<Button-1>',self.refresh)
        self.menu.bind('<<ComboboxSelected>>',self.select)
        self.refresh()
        self.menu.current(0)
        self.play = ttk.Button(bar,text='Pause',command=self.toggle)
        self.play.pack(side='left',padx=14)
        self.show_eyes = tk.BooleanVar(value=True)
        ttk.Checkbutton(bar,text='Stereo',variable=self.show_eyes).pack(side='left')
        self.frames = None
        self.outcome = None
        config = root/'experiment.json'
        spec = json.loads(config.read_text()) if config.exists() else {}
        length = spec.get('rotation_ticks',215)
        self.vision = None
        if 'boundary' in spec:
            from projection import Vision
            self.vision = Vision(**spec['vision'])
        self.slider = ttk.Scale(bar,from_=1,to=length,length=400)
        self.slider.pack(side='right')
        self.slider.bind('<ButtonPress-1>',lambda _: self.pause())
        self.plot = tk.Canvas(window,width=1000,height=630,bg=BG,highlightthickness=0)
        self.plot.pack()
        self.rows = []
        self.last_stats = {}
        self.key = None
        self.last_tick = 0
        self.running = True
        self.tick()

    def refresh(self,event=None):
        try:
            self.files = snapshots(self.root)
            self.menu.configure(values=['Follow live',*self.files])
        except (OSError,ValueError):
            pass

    def select(self,event=None):
        name = self.menu.get()
        self.rows = []
        self.frames = self.outcome = None
        if name in self.files:
            path = self.files[name]
            self.rows = json.loads(path.read_text())['diagnostic']
            if path.with_suffix('.npy').is_file():
                self.frames = np.load(path.with_suffix('.npy'),mmap_mode='r',allow_pickle=False)
            report = report_path(self.root)
            if report.is_file():
                self.outcome = next((r for r in json.loads(report.read_text())['trials']
                                     if f"{r['seed']}-{r['arm']}"==path.stem),None)
            self.slider.configure(to=len(self.rows))
            self.slider.set(1)
        self.running = True
        self.play.configure(text='Pause')

    def pause(self):
        self.running = False
        self.play.configure(text='Play')

    def toggle(self):
        if self.running:
            self.pause()
        else:
            self.running = True
            self.play.configure(text='Pause')

    def label(self,x,y,text,size=10,color=FG,bold=False):
        self.plot.create_text(x,y,anchor='w',fill=color,text=text,
            font=('Segoe UI',size,'bold' if bold else 'normal'))

    def tick(self):
        try:
            if self.rows:
                n = round(self.slider.get())
                row = self.rows[n-1]
                self.draw(dict(row,arm=self.menu.get()[0],tick=n,
                               peak=max(x['capability']['speed'] for x in self.rows[:n]),
                               trail=[x['position'] for x in self.rows[:n]]))
                if self.running:
                    self.slider.set(n%len(self.rows)+1)
            elif self.running:
                doc = json.loads((self.root/'live.json').read_text())
                self.slider.set(doc['tick'])
                self.draw(doc)
        except (OSError,ValueError):
            self.plot.delete('all')
            self.label(28,55,'Waiting for a swim…',16)
        self.window.after(50 if self.rows else 125,self.tick)

    def path(self,data,height,axis):
        c = self.plot
        p = data['prediction']
        c.create_rectangle(22,height,646,height+207,fill=PANEL,width=0)
        self.label(37,height+17,'TOP   /   right +Y' if axis==1 else 'SIDE   /   up +Z',9,MUTED,True)
        self.label(461,height+17,'Forward distance  ·  m',9,MUTED)
        def project(pt):
            return (max(24,min(644,59+66*pt[0])),
                    max(height+27,min(height+191,height+109-36*pt[axis])))
        for m in range(9):
            x,_ = project([m,0,0])
            c.create_line(x,height+33,x,height+184,fill='#20404d')
            self.label(x-3,height+194,str(m),8,MUTED)
        c.create_line(45,height+109,632,height+109,fill='#38606b')
        def line(points,color,dash=None):
            if points and len(points)>1:
                c.create_line(*(project(v) for v in points),width=2,fill=color,dash=dash)
        def point(pt,color,r=5,ring=False):
            if pt is not None:
                x,y = project(pt)
                c.create_oval(x-r,y-r,x+r,y+r,fill='' if ring else color,outline=color,width=2)
        line(data['trail'],AQUA)
        line([data['position'],*p.get('fish_knots',[])],AQUA,(4,4))
        line(p.get('target_knots'),GOLD,(4,4))
        point(data['position'],AQUA)
        point(p.get('position'),GOLD)
        point(p.get('meeting_point',p.get('planned_target',p.get('goal'))),PINK,8,True)

    def stereo(self,d):
        if not self.show_eyes.get():
            return False
        if self.frames is not None:
            eyes = self.frames[d['tick']-1]
        elif 'eyes' in d:
            eyes = np.frombuffer(base64.b64decode(d['eyes']),np.uint8).reshape(2,256,256)
        else:
            return False
        c = self.plot
        c.create_rectangle(22,70,646,506,fill=PANEL,width=0)
        self.images = []
        for i,side in enumerate(('LEFT','RIGHT')):
            x = 54+i*303
            self.label(x,97,side+' EYE',10,AQUA,True)
            image = self.photo_image(data=b'P5\n256 256\n255\n'+eyes[i].tobytes(),format='PPM')
            self.images.append(image)
            c.create_image(x,118,image=image,anchor='nw')
        p = d['prediction']
        if 'coarse_boxes' in p:
            method = p.get('boundary_method','learned')
            selected = PINK if method=='geometric' else AQUA
            for key,color in [('coarse_boxes',GOLD),('boundary',selected)]:
                for i,box in enumerate(p.get(key,[])):
                    for line in eye_outline(box,self.vision):
                        points = (line+[54+303*i,118]).ravel().tolist()
                        c.create_line(*points,fill=color,width=1 if key=='coarse_boxes' else 2)
            self.label(54,382,'Coarse detection',9,GOLD,True)
            if 'boundary' in p:
                self.label(357,382,method.title()+' boundary',9,selected,True)
            elif 'boundary_method' in p:
                self.label(357,382,'No confident fit',9,MUTED,True)
        text = ('Stereo fix on patch' if 'patch_normal' in p else
                'Extrapolating rotation' if 'patch_omega' in p else 'No patch estimate')
        if p.get('objective')=='timed-touch':
            text = 'Timing from '+p['clock_source'] if 'clock_source' in p else 'Estimating pulse'
            period = p.get('disk_period',p.get('period'))
            if period:
                self.label(360,405,f"Cycle    {period:.2f} s",12,GOLD)
        self.label(53,405,text,13,FG,True)
        if 'patch_omega' in p:
            self.label(360,405,f"Spin    {np.linalg.norm(p['patch_omega']):.2f} rad/s",12,GOLD)
        if 'surface_state' in p or 'memory_sigma' in p:
            state = p.get('surface_state',p.get('strategy','search'))
            status = state.title()
            if state=='wait':
                status += f" {p['wait_elapsed']:.2f} s"
            if 'launch' in p and p['launch']>d['tick']:
                status += f"     launch in {(p['launch']-d['tick'])*.05:.2f} s"
            if 'memory_sigma' in p:
                status += f"     spread {np.degrees(p['memory_sigma']):.1f} deg"
            self.label(53,427,status,10,AQUA,True)
        if self.outcome and 'marked' in self.outcome:
            t = self.outcome['first_s']
            title = 'No physical contact'
            if t is not None:
                kind = 'Patch hit' if self.outcome.get('marked') else 'Outside patch'
                title = f"{kind} at {t:.2f} s    /    {self.outcome['error_deg']:.1f}° from mark center"
            self.label(53,449,'Replay result    ·    '+title,11,GOLD,True)
        if self.outcome and 'timed' in self.outcome:
            self.label(53,449,self.pulse_result(),11,GOLD,True)
        self.label(53,483,'Uncheck Stereo to inspect the predicted trajectories.',10,MUTED)
        return True

    def pulse_result(self):
        result = self.outcome
        radius = result['touch_radius_cm']
        target = 20. if result['path']=='pulse' else 31.25
        outcome = 'No touch' if radius is None else f'First touch {radius:.2f} cm'
        status = 'Hit' if result['timed'] else 'Miss'
        return f'{status}   /   {outcome}   /   Requested radius {target:.2f} cm'

    def draw(self,d):
        c = self.plot
        c.delete('all')
        e,p = d['capability'],d['prediction']
        self.label(22,33,'Colony    /    Interception',18,FG,True)
        self.label(348,34,f"ARM  {d['arm']}     •     {d['tick']*.05:5.2f} s",11,AQUA,True)
        if d['tick']>215:
            self.label(541,34,'EXTENDED',10,GOLD,True)
        mode = 'REPLAY' if self.rows else 'LATEST'
        self.label(675,33,f"{mode}     /     {d['control_ms']:.1f} / {CONTROL_BUDGET_MS} ms",12,
                   PINK if d['control_ms']>CONTROL_BUDGET_MS else AQUA,True)
        if not self.stereo(d):
            self.path(d,70,1)
            self.path(d,287,2)
            if self.outcome and 'timed' in self.outcome:
                self.label(38,483,self.pulse_result(),10,GOLD,True)
            for x,text,color in ((28,'Fish',AQUA),(130,'Tracked object',GOLD),(300,'Meeting point',PINK),(460,'Dashed = forecast',MUTED)):
                self.label(x,519,text,10,color,True)
        c.create_rectangle(668,70,978,494,fill=PANEL,width=0)
        self.label(686,94,'BODY ESTIMATE',10,MUTED,True)
        self.label(686,133,f"{e['speed']:.2f}   /   {e['full_mps']:.2f} m/s",19,AQUA,True)
        self.label(686,160,'Inertial speed   /   estimated maximum',10,MUTED)
        self.label(686,517,f"Peak measured speed    {d.get('peak',e['speed']):.2f} m/s",11,AQUA)
        def value(v):
            return '—' if v is None else f'{v:.2f}'
        rows = [('Tail command',f"{d['action'][0]:+.0%}"),
                ('Available thrust',f"{2.1*e['strength']:.2f} N"),
                ('Resistance',f"{e['scale']:.2f} ×"),
                ('Delay',f"{e['delay_ms']} ms"),
                ('Stop distance',value(e['stop_m'])+' m'),
                ('Glide in 1 s',value(e['glide_m'])+' m'),
                ('Turn radius',value(e['turn_radius_m'])+' m'),
                ('Pectoral command',f"{d['fin']:+.0%}"),
                ('Confidence',f"{e['confidence']:.0%}")]
        for j,(key,v) in enumerate(rows):
            self.label(686,199+31*j,key,11,MUTED)
            self.label(863,199+31*j,v,11,FG,True)
        c.create_rectangle(686,464,960,469,width=0,fill=BG)
        c.create_rectangle(686,464,686+274*e['confidence'],469,width=0,fill=AQUA)
        c.create_rectangle(22,548,978,613,width=0,fill=PANEL)
        key = d.get('seed',self.menu.get()),d['arm']
        if self.key!=key or d['tick']<self.last_tick:
            self.last_stats = {}
        self.key,self.last_tick = key,d['tick']
        if 'opportunities' in p:
            self.last_stats = p['opportunities']
        stats = self.last_stats
        ok = stats.get('reachable',0)
        counts = f"{ok} / {stats['tested']-ok}" if stats else '—'
        title = 'REACHABLE / EXCLUDED'
        if 'arrival' in p:
            a = p['arrival']
            title = 'CONTACT SCORE / PATHS'
            counts = f"{a['probability']:.0%} / {a['candidates']}"
        if 'detector_px' in p:
            title = 'INPUT / CONFIDENCE' if 'boundary_method' in p else 'INPUT / RIM SUPPORT'
            support = f"{p['boundary_support']:.0%}" if 'boundary_support' in p else '—'
            counts = f"{p['detector_px']} px / {support}"
        def countdown(key):
            if key not in p:
                return '—'
            return f"{max(0,p[key]*.05-p['time']):.2f} s"
        for x,title,val in [(40,'PLAN',p.get('strategy','short horizon')),
                            (232,'LAUNCH IN',countdown('launch')),
                            (400,'MEET IN',countdown('deadline')),
                            (547,title,counts),
                            (808,'DRIVE','glide' if d['glide'] else e['effort'] if d['arm'] in 'BDMTVHRWL' else 'original')]:
            self.label(x,566,title,9,MUTED,True)
            self.label(x,590,val,12,FG,True)


def report_path(root):
    study = root/'rotation_report.json'
    return study if study.exists() else root/'report.json'


def replay_index(root,files):
    # For the extended rotation experiment start with a late, successful
    # first touch if one was recorded. Every swim stays in the selector.
    preferred = next((s for s in ('H ','V ','T ') if any(name.startswith(s) for name in files)),'M ')
    config = root/'experiment.json'
    if config.exists():
        spec = json.loads(config.read_text())
        if spec.get('default_arm') or spec.get('rotation_study'):
            preferred = spec.get('default_arm','B')+' '
    report = report_path(root)
    if report.exists():
        trials = json.loads(report.read_text())['trials']
        hits = [(w['slow_s'],row['seed'],row['arm']) for row in trials if row.get('marked')
                for w in row.get('waits',[]) if w['anticipated']]
        if hits:
            _,seed,arm = max(hits)
            for i,path in enumerate(files.values(),1):
                if path.stem==f"{seed}-{arm}":
                    return i
        for row in trials:
            if row['arm']==preferred[0] and row.get('marked') and row['first_s']>10.75:
                for i,path in enumerate(files.values(),1):
                    if path.stem==f"{row['seed']}-{row['arm']}":
                        return i
    return next((i for i,name in enumerate(files,1) if name.startswith(preferred)),1)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('--replay',action='store_true')
    args = parser.parse_args()
    if (args.root/'interception.json').is_file():
        from autonomous.rotate import watch
        watch(args.root)
        raise SystemExit
    import tkinter as tk
    win = tk.Tk()
    deck = Deck(win,args.root)
    if args.replay and deck.files:
        deck.menu.current(replay_index(args.root,deck.files))
        deck.select()
    win.mainloop()
