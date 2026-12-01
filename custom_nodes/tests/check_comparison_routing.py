"""Real Comfy video objects and local encodes; no provider calls or uploaded media."""
import importlib.util,itertools,sys,tempfile
from pathlib import Path
import av,numpy as np,torch
runtime=Path(sys.argv[1]);package_root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(runtime))
with tempfile.TemporaryDirectory(prefix='comparison-routing-') as temporary:
    sys.argv=[sys.argv[0],'--cpu','--base-directory',temporary]
    import comfy.options
    comfy.options.enable_args_parsing()
    from comfy_api.latest import InputImpl
    from comfy_execution.graph import ExecutionBlocker
    import folder_paths
    spec=importlib.util.spec_from_file_location('comparison_routing_check',package_root/'__init__.py',submodule_search_locations=[str(package_root)])
    module=importlib.util.module_from_spec(spec);sys.modules[spec.name]=module;spec.loader.exec_module(module)
    from comparison_routing_check.nodes import CartwheelPrepareVideoReferences as Prepare
    from comparison_routing_check.comparison import CartwheelCompareVideos as Compare
    out=Path(folder_paths.get_output_directory());out.mkdir(parents=True,exist_ok=True)
    def clip(name,color):
        path=out/(name+'.mp4')
        with av.open(str(path),'w') as output:
            stream=output.add_stream('libx264',rate=24);stream.width=stream.height=32;stream.pix_fmt='yuv420p'
            for _ in range(72):
                frame=av.VideoFrame.from_ndarray(np.full((32,32,3),color,dtype=np.uint8),format='rgb24')
                for packet in stream.encode(frame):output.mux(packet)
            for packet in stream.encode():output.mux(packet)
        return InputImpl.VideoFromFile(str(path))
    camera=clip('camera',[230,20,20]);passes=[clip('depth',[10,20,230]),clip('normal',[20,230,20]),clip('pose',[200,200,200])]
    switches=['use_camera_video','use_depth','use_normal','use_pose'];frame=torch.zeros((1,32,32,3))
    assert [o.id for o in Prepare.define_schema().outputs][-2:]==['prepared_references','edited_camera_video']
    for model in ['Seedance 2.5','MiniMax H3']:
        for values in itertools.product([False,True],repeat=4):
            if model=='MiniMax H3' and sum(values)>3:continue
            result=Prepare.execute(camera,model=model,start_seconds=.5,reference_duration=2,reference_image=frame,
                depth_video=passes[0],normal_video=passes[1],pose_video=passes[2],**dict(zip(switches,values)))
            comparison=result[10];pack=result[9]
            assert comparison.get_stream_source()==camera.get_stream_source()
            assert comparison.get_active_trim_window()[0]==.5 and comparison.get_duration()==2
            assert len(pack['videos'])==sum(values)
            if any(values):assert result[0].get_stream_source()==([camera]+passes)[values.index(True)].get_stream_source()
        result=Prepare.execute(camera,model=model,start_seconds=.5,reference_duration=2,use_camera_video=False,use_depth=True,depth_video=passes[0])
        comparison=Compare.execute(True,result[10],passes[1]);saved=Path(comparison[0].get_stream_source());assert saved.is_file()
        with av.open(str(saved)) as media:
            assert not media.streams.audio
            image=next(media.decode(video=0)).to_ndarray(format='rgb24');h,w,_=image.shape
            left=image[h//2,w//4];right=image[h//2,w*3//4]
            assert left[0]>left[1]+100 and left[0]>left[2]+100,'Comparison must show red edited camera, not blue depth'
            assert right[1]>right[0]+100,'Generated side must remain green'
    assert isinstance(Compare.execute(False)[0],ExecutionBlocker)
    print('PASS: both models, all valid reference toggle combinations including no camera refs, exact comparison window, unchanged AI references, actual side-by-side pixels and silent local output; preview remains disabled.')
