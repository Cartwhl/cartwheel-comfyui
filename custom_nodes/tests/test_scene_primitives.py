import copy
import math
import unittest
from test_camera import camera

class ScenePrimitiveTests(unittest.TestCase):
    def shape(self, kind='cube', identity='shape-1'):
        return {'id':identity,'type':kind,'visible':True,'position':[0,0,0],'quaternion':[0,0,0,1],'scale':[1,1,1]}

    def test_all_types_and_camera_round_trip(self):
        for kind in ['cube','sphere','cylinder','cone','pyramid','hemisphere','torus']:
            with self.subTest(kind=kind):
                shape=self.shape(kind);shape.update(position=[-3.5,2,10],quaternion=[0,math.sqrt(.5),0,math.sqrt(.5)],scale=[.5,3,2])
                settings=copy.deepcopy(camera.DEFAULT_SETTINGS)|{'scene_shapes':[shape]}
                clean=camera.camera_settings(settings,[1],1,'world',4)
                self.assertEqual(clean['scene_shapes'],[shape]);self.assertIsNot(clean['scene_shapes'][0],shape)
        self.assertEqual(camera.camera_settings(copy.deepcopy(camera.DEFAULT_SETTINGS),[1],1,'world',4)['scene_shapes'],[])

    def test_invalid_data_and_limits(self):
        bad=[None,{},[None],[self.shape('script')],[self.shape(identity='../shape')],
             [self.shape(),self.shape()], [self.shape()|{'position':[True,0,0]}],
             [self.shape()|{'position':[0,float('nan'),0]}],[self.shape()|{'scale':[0,1,1]}],
             [self.shape()|{'scale':[-1,1,1]}],[self.shape()|{'quaternion':[0,0,0,0]}],
             [self.shape()|{'quaternion':[0,0,0,2]}],[self.shape()|{'type':[]}],[self.shape()|{'visible':'false'}],
             [self.shape(identity=f'shape-{i}') for i in range(11)]]
        for value in bad:
            with self.subTest(value=value),self.assertRaises(ValueError):camera.validate_scene_shapes(value)

    def test_defaults_and_unknown_fields(self):
        original={'id':'shape-1','type':'cube','code':'never execute'}
        self.assertEqual(camera.validate_scene_shapes([original]),[self.shape()])

class SceneShapeSaveTests(unittest.TestCase):
    from test_local_jobs import LocalJobsTests as _Base
    setUp = _Base.setUp
    tearDown = _Base.tearDown

    def test_named_saved_scene_and_exported_recipe_restore_shapes(self):
        import json
        import shutil
        from test_local_jobs import TimelineLocalJobsTests, camera as local_camera, jobs, motion_io
        settings=TimelineLocalJobsTests.sequence(self)
        shapes=[{'id':'shape-cube','type':'cube','visible':False,'position':[2,.5,-3],'quaternion':[0,0,0,1],'scale':[2,1,.5]},
                {'id':'shape-dome','type':'hemisphere','visible':True,'position':[-2,1,4],'quaternion':[0,0,0,1],'scale':[1,3,1]}]
        settings['scene_shapes']=shapes
        self.camera=local_camera.make_camera(self.motion,settings)
        self.track['editor_recipe']=self.camera['settings'];self.video.with_suffix('.camera.json').write_text(json.dumps(self.track))
        exported=self.root/'exported-camera.json';exported.write_text(json.dumps(self.track))
        imported=motion_io.import_motion([self.glb],exported,self.output)
        self.assertEqual(imported['saved_editor_settings']['scene_shapes'],shapes)
        saved=jobs.save_job(self.output,self.motion,self.camera,self.video,fps=24,size='720p',title='Scene shapes')
        shutil.rmtree(self.output/'cartwheel/scenes')
        loaded=jobs.load_job(self.output,saved['id'])
        self.assertEqual(loaded['saved_editor_settings']['scene_shapes'],shapes)
        self.assertEqual(len(loaded['saved_editor_settings']['camera_timeline']['segments']),2)
        self.assertEqual(local_camera.make_camera(loaded,loaded['saved_editor_settings'])['settings']['scene_shapes'],shapes)
