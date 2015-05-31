package geneuron.creature

import geneuron.Coefficient
import geneuron.neuron.{Neuron, NeuronCluster}
import org.newdawn.slick.geom.{Circle, Line, Vector2f}
import org.newdawn.slick.{Color, GameContainer, Graphics}

import scala.util.Random

object Creature {
  val neuronLayers = Seq(29, 30, 7)
}

/**
 * Input: Environment, Output: Decisions
 * I.  0: Forward eye target distance
 * I.  1: Forward eye target R
 * I.  2: Forward eye target G
 * I.  3: Forward eye target B
 * I.  4: Half left eye target distance
 * I.  5: Half left eye target R
 * I.  6: Half left eye target G
 * I.  7: Half left eye target B
 * I.  8: Half right eye target distance
 * I.  9: Half right eye target R
 * I. 10: Half right eye target G
 * I. 11: Half right eye target B
 * I. 12: Left eye target distance
 * I. 13: Left eye target R
 * I. 14: Left eye target G
 * I. 15: Left eye target B
 * I. 16: Right eye target distance
 * I. 17: Right eye target R
 * I. 18: Right eye target G
 * I. 19: Right eye target B
 * I. 20: Forward velocity
 * I. 21: Lateral velocity(Right+)
 * I. 22: Angular velocity(Right+)
 * I. 23: Energy
 * IO 24: Viewing angle
 * IO 25: Power level of forward propeller
 * IO 26: Power level of rotation propeller
 * IO 27: Body color R
 * IO 28: Body color G
 * IO 29: Body color B
 * .O 30: Intention(Reproduce:1.0F, Eat:0.0F)
 */
class Creature(x: Float, y: Float, val gene: Array[Double] = Array.fill(30 * 30 + 31 * 7)(Random.nextDouble() * 10F - 5F)) {
  /* I/O Array*/
  val io: Array[Float] = Array.fill(31)(0.0F)

  /* Physics */
  val front: Vector2f = new Vector2f(0.0F, 1.0F)
  val acl: Vector2f = new Vector2f(0.0F, 0.0F)
  val vel: Vector2f = new Vector2f(0.0F, 0.0F)
  val pos: Vector2f = new Vector2f(x, y)
  var vo = Random.nextFloat()
  var energy: Double = 100.0
  def viewingAngle: Float = io(24)
  def forwardProp: Float = io(25)
  def rotateProp: Float = io(26)
  def r: Float = io(27)
  def g: Float = io(28)
  def b: Float = io(29)
  def intention: Boolean = 0.5F < io(30)
  val color: Color = new Color(255.0F, 255.0F, 255.0F)
  val circle: Circle = new Circle(x, y, Coefficient.size)
  val lines: Array[Line] = Array.fill(5)(new Line(x, y, x, y))

  def updatePhysics(): Boolean = {
    vo += rotateProp * Coefficient.rotateProp
    front.sub(vo)
    acl.set(front.getNormal.scale(forwardProp * Coefficient.forwardProp))
    vel.add(acl)
    pos.add(vel)
    energy -= acl.length() * Coefficient.energy
    color.r = r * 255.0F
    color.g = g * 255.0F
    color.b = b * 255.0F
    circle.setCenterX(pos.getX)
    circle.setCenterY(pos.getY)
    lines(0).set(pos, pos.copy.add(front.getNormal.scale(Coefficient.sight)))
    lines(1).set(pos, pos.copy.add(front.getNormal.sub(0.0F + 1.0 * Coefficient.angle * viewingAngle).scale(Coefficient.sight)))
    lines(2).set(pos, pos.copy.add(front.getNormal.sub(0.0F - 1.0 * Coefficient.angle * viewingAngle).scale(Coefficient.sight)))
    lines(3).set(pos, pos.copy.add(front.getNormal.sub(0.0F + 2.0 * Coefficient.angle * viewingAngle).scale(Coefficient.sight)))
    lines(4).set(pos, pos.copy.add(front.getNormal.sub(0.0F - 2.0 * Coefficient.angle * viewingAngle).scale(Coefficient.sight)))
    0.0F < energy
  }

  /* Brain */
  val neuron: Neuron = new NeuronCluster(Creature.neuronLayers, gene)

  def update() = {
    def sigmoid(x: Double): Double = 1 / (Math.exp(-x) + 1)
    val lv = vel.copy()
    lv.setTheta(front.getTheta)
    io.update(20, sigmoid(lv.x.toDouble).toFloat) // Forward velocity
    io.update(21, sigmoid(lv.y.toDouble).toFloat) // Lateral velocity(Right+)
    io.update(22, sigmoid(vo.toDouble).toFloat) // Angular velocity(Right+)
    io.update(23, sigmoid(energy - 5.0).toFloat) // Energy
    neuron.process(io.map(_.toDouble)).map(_.toFloat).copyToArray(io, 24)
    updatePhysics()
  }

  def render(gc: GameContainer, g: Graphics) = {
    /* Swap Context */
    val swapColor = g.getColor
    g.pushTransform()

    /* Circle */
    g.setColor(color)
    g.fill(circle)

    /* Line */
    g.setColor(Color.pink)
    lines.foreach(g.draw)

    /* Reset to Context */
    g.setColor(swapColor)
    g.popTransform()
  }
}
