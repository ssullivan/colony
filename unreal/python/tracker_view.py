"""Optional read-only stereo monitor. Separate from the COL1 control channel."""
import json
import mmap
import struct
import time

SIZE = 4096+131072


def channel(slot):
    return mmap.mmap(-1, SIZE, tagname=rf"Local\ColonyTrackerView_{slot}")


def publish(mem, eyes, seed, mode, row, hits):
    t = row['tracking']
    direction = row.get('direction')
    names = ('UP','DOWN','LEFT','RIGHT','UP + LEFT','UP + RIGHT','DOWN + LEFT','DOWN + RIGHT')
    route = 'Legacy' if direction is None else names[direction]
    payload = json.dumps(dict(mode=mode, route=route, seed=seed, tick=row['t'], gaze=row['pose'],
        hits=hits, ms=row['control_ms'], source=t['source'], candidate=t.get('candidate'),
        confidence=t.get('confidence'), confirmed=row['confirmed'], observed=row['observed'],
        predicted=row['intercept'], reason=t['reason'])).encode()
    seq = time.monotonic_ns() & 0x7ffffffe
    struct.pack_into('<II', mem, 0, seq+1, len(payload))
    mem[8:8+len(payload)] = payload
    mem[4096:] = eyes.tobytes()
    struct.pack_into('<I', mem, 0, seq)


def watch(slot):
    import tkinter as tk
    from PIL import Image, ImageTk, ImageDraw
    import numpy as np
    # Invert the square radial warp for the overlay only.
    def point(pixel):
        v = (np.array(pixel)-127.5)/128
        r = max(abs(v))
        a,b = 0.,1.
        for _ in range(18):
            m = (a+b)/2
            if m*(.25+.75*m*m)<r:
                a = m
            else:
                b = m
        return 192*(1+v*m/max(r,1e-8))

    mem = channel(slot)
    root = tk.Tk()
    root.title('Colony  /  Live stereo tracking')
    root.configure(bg='#061d29')
    def label(size,color):
        w = tk.Label(root,bg='#061d29',fg=color,font=('Segoe UI',size),anchor='w')
        w.pack(fill='x',padx=16,pady=4)
        return w
    title = label(15,'#ffffff')
    title.configure(text='Waiting for the first control frame')
    view = label(10,'white')
    stats = label(12,'#93ede3')
    status = label(11,'#ffffff')
    last = None
    received = time.monotonic()
    def refresh():
        nonlocal last,received
        seq,n = struct.unpack_from('<II',mem)
        if seq and not seq%2 and seq!=last and 0<n<4088:
            data = mem[:]
            if seq==struct.unpack_from('<I',mem)[0]:
                received = time.monotonic()
                last = seq
                row = json.loads(data[8:8+n])
                eyes = np.frombuffer(data,np.uint8,offset=4096).reshape(2,256,256)
                image = Image.fromarray(np.hstack(eyes)).resize((768,384)).convert('RGB')
                draw = ImageDraw.Draw(image)
                for key,color,radius in [('candidate','#ffb546',17),('confirmed','#47f8dd',11)]:
                    if row[key] is not None:
                        x,y = point(row[key])
                        for offset in (0,384):
                            draw.ellipse((offset+x-radius,y-radius,offset+x+radius,y+radius),outline=color,width=2)
                view.image = ImageTk.PhotoImage(image)
                view.configure(image=view.image)
                title.configure(text=f"{row['mode'].upper()}    /    {row.get('route','')}    /    Reef {row['seed']}    /    Step {row['tick']}")
                c = row['confidence']
                confidence = '-' if c is None else f'{c:.2f}'
                yaw,pitch = row['gaze']
                stats.configure(text=f"Source  {row['source']}     Confidence  {confidence}     Gaze  {yaw:+.1f}, {pitch:+.1f}     All hits  {row['hits']}     {row['ms']:.1f} ms")
                state = 'confirmed' if row['confirmed'] is not None else 'observed' if row['observed'] is not None else 'memory' if row['predicted'] else 'search'
                status.configure(text=f"{state}   /   {row['reason']}     Amber = candidate    Teal = confirmed    (center bearing)")
        if last and time.monotonic()-received>3:
            title.configure(text='No new observations    /    Last frame')
        root.after(80,refresh)
    refresh()
    root.mainloop()
    mem.close()


if __name__=='__main__':
    import sys
    watch(int(sys.argv[1]))
