"""Causal choice between timing and replanning on accepted binocular fixes."""
from track_memory import MAX_GAP


class Selector:
    def __init__(self):
        self.score = 0.
        self.gap = 0
        self.replan = False

    def step(self,p):
        if 'observation' not in p:
            self.gap += 1
            if self.gap>MAX_GAP:
                self.score = 0.
                self.replan = False
        else:
            self.gap = 0
            pair = p.get('ring_pair')
            # When a rim leaves the image, absence of a hole is unreliable.
            if pair is not None and p.get('shape_in_frame',True):
                a,b = pair
                if abs(a-b)<=.35:
                    vote = max(-1.,min(1.,(a+b-1.)*2.))
                    strength = min(1.,max(0.,p['confidence']*2))
                    self.score = min(48.,max(-48.,self.score+vote*strength))
                    if self.score>=3.:
                        self.replan = True
                    elif self.score<=-3.:
                        self.replan = False
        return self.replan
